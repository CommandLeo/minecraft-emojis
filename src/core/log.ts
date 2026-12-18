import { clearLine, cursorTo } from "node:readline";
import { styleText } from "node:util";

export type LogMode = "off" | "text" | "json";

let mode: LogMode = "text";
let stepWidth = 16;
let redrawProgress: (() => void) | undefined;

export function configureLog(options: { mode?: LogMode; silent?: boolean; json?: boolean } = {}): void {
  mode = options.mode ?? (options.silent ? "off" : options.json ? "json" : options.silent === false ? "text" : mode);
}

/** Applies standard library logging options; library calls default to `"off"`. */
export function configureLogFromOptions(options: { log?: LogMode; silent?: boolean; json?: boolean }): void {
  configureLog({
    mode:
      options.log ??
      (options.silent === true ? "off" : options.json ? "json" : options.silent === false ? "text" : "off"),
  });
}

export function getLogMode(): LogMode {
  return mode;
}

export function setLogMode(value: LogMode): void {
  configureLog({ mode: value });
}

export function setSilent(value: boolean): void {
  configureLog({ mode: value ? "off" : "text" });
}

/** Widens the label column to fit a group of step rows, keeping values aligned. */
export function setStepWidth(labels: readonly string[]): void {
  stepWidth = Math.max(16, ...labels.map(label => label.length));
}

/** Lets the active progress bar repaint its line after a log moved the cursor. */
function setProgressRedraw(redraw: (() => void) | undefined): void {
  redrawProgress = redraw;
}

/** Clears the inline progress line so a log line never shares its row. */
function clearProgressLine(): void {
  if (redrawProgress !== undefined && process.stderr.isTTY) process.stderr.write("\r\x1b[K");
}

type Level = "info" | "warn" | "error";

/** Text mode writes to stdout (stderr for warnings); JSON mode is stderr-only, keeping stdout parseable. */
function emitLog(level: Level, event: string, data: Record<string, unknown>, text?: () => string | string[]): void {
  if (mode === "off") return;
  if (mode === "json") {
    process.stderr.write(`${JSON.stringify({ ts: new Date().toISOString(), level, event, ...data })}\n`);
    return;
  }
  const rendered = text?.();
  if (rendered === undefined) return;
  const write = level === "info" ? console.log : console.error;
  clearProgressLine();
  for (const line of Array.isArray(rendered) ? rendered : [rendered]) write(line);
  redrawProgress?.();
}

export function printHeader(title: string, detail?: string): void {
  emitLog(
    "info",
    "run.start",
    { title, ...(detail ? { detail } : {}) },
    () => `\n${styleText(["bold", "cyan"], title)}${detail ? styleText("dim", ` · ${detail}`) : ""}`,
  );
}

export function printSection(title: string): void {
  emitLog("info", "log.section", { title }, () => `\n${styleText("bold", title)}`);
}

/** Writes an empty line between sections; other log modes ignore it. */
export function printBlankLine(): void {
  if (mode === "text") console.log();
}

export function printStep(label: string, value?: string): void {
  const left = styleText("dim", label.padEnd(stepWidth));
  emitLog(
    "info",
    "log.step",
    { label, ...(value === undefined ? {} : { value }) },
    () => `  ${styleText("green", "✓")} ${left}${value === undefined ? "" : `  ${value}`}`,
  );
}

export function printDetail(message: string): void {
  emitLog("info", "log.detail", { message }, () => styleText("dim", `    ${message}`));
}

export function printWarning(message: string): void {
  emitLog("warn", "log.warning", { message }, () => styleText("yellow", `warning: ${message}`));
}

export function printErrorDetails(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  emitLog("error", "run.error", { message, ...(stack ? { stack } : {}) }, () => {
    if (!stack) return styleText("red", `error: ${message}`);
    return [styleText("red", `error: ${message}`), styleText("dim", stack)];
  });
}

export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDuration(milliseconds: number): string {
  const seconds = milliseconds / 1000;
  if (seconds < 1) return "<1s";
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  return `${Math.floor(seconds / 60)}m ${Math.ceil(seconds % 60)}s`;
}

export interface ProgressOptions {
  label: string;
  total: number;
  /** Count unit, or "bytes" for readable sizes. */
  unit: string;
  /** Name of the current item, shown at the end of the bar. */
  item?: string;
  /** Spaces in front of the bar; nest it under its step with 4. */
  indent?: number;
}

export interface Progress {
  update(current: number, item?: string): void;
  /** Stops the bar without reporting completion. Safe to call after `done`. */
  close(): void;
  done(): void;
}

const JSON_PROGRESS_INTERVAL = 500;
/** Repaint rate while the bar is active; also picks up terminal resizes. */
const REFRESH_MS = 100;
/** Widest the bar block grows before the line gets padded out with spaces. */
const MAX_BAR_WIDTH = 24;
// The bar usually outlives a resize with a stale `columns`; keep autowrap off for the
// whole run so the terminal never reflows the line into a second row.
const DISABLE_WRAP = "\x1b[?7l";
const ENABLE_WRAP = "\x1b[?7h";

/**
 * Inline progress bar on stderr. It draws on a TTY and stays inert elsewhere, so
 * piped runs only get the recap.
 */
export function startProgress(options: ProgressOptions): Progress {
  const runMode = mode;
  const started = Date.now();
  const total = Math.max(0, options.total);
  const indent = " ".repeat(options.indent ?? 2);
  const totalText = options.unit === "bytes" ? formatBytes(total) : formatCount(total);
  const active = runMode === "text" && process.stderr.isTTY === true;
  let current = 0;
  let currentItem = options.item;
  let lastPaint = 0;
  let lastJsonUpdate = 0;
  let lastLine = "";
  let finished = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let removeExitHook: (() => void) | undefined;

  const amount = (value: number): string =>
    options.unit === "bytes" ? formatBytes(value) : `${formatCount(value)} ${options.unit}`;
  // The running value is padded to the total's width, so the bar keeps its place.
  const ratio = (value: number): string =>
    `${(options.unit === "bytes" ? formatBytes(value) : formatCount(value)).padStart(totalText.length)}` +
    `/${totalText}${options.unit === "bytes" ? "" : ` ${options.unit}`}`;

  const line = (): string => {
    const columns = process.stderr.columns || 80;
    // A zero total counts as complete.
    const progress = total === 0 ? 1 : Math.min(1, current / total);
    const percent = `${String(Math.round(progress * 100)).padStart(3)}%`;
    const fullMiddle = ` ${percent} ${ratio(current)}`;
    // On narrow terminals drop the counts/unit, then the label, before overflowing.
    let prefix = `${indent}${options.label.padEnd(stepWidth)} `;
    let middle = prefix.length + 1 + fullMiddle.length > columns - 1 ? ` ${percent}` : fullMiddle;
    if (prefix.length + 1 + middle.length > columns - 1) prefix = `${options.label} `;
    if (prefix.length + 1 + middle.length > columns - 1) prefix = "";
    const width = Math.max(1, Math.min(MAX_BAR_WIDTH, columns - 1 - prefix.length - middle.length - 1));
    const filled = Math.round(width * progress);
    const graphic = `${styleText("cyan", "█".repeat(filled))}${styleText("dim", "░".repeat(width - filled))}`;
    const room = columns - 1 - prefix.length - middle.length - width - 3;
    const item = currentItem && room > 0 ? ` · ${String(currentItem).slice(0, room)}` : "";
    return `${prefix}${graphic}${middle}${item}`;
  };

  const paint = (force = false): void => {
    if (!active || finished) return;
    const next = line();
    if (!force && next === lastLine) return;
    lastPaint = Date.now();
    cursorTo(process.stderr, 0);
    process.stderr.write(next);
    clearLine(process.stderr, 1);
    lastLine = next;
  };

  if (active) {
    process.stderr.write(DISABLE_WRAP);
    // An early throw must not leave the terminal with autowrap off.
    const onExit = () => process.stderr.write(ENABLE_WRAP);
    process.once("exit", onExit);
    removeExitHook = () => process.off("exit", onExit);
    paint(true);
    timer = setInterval(() => paint(), REFRESH_MS);
    // A bar left open by an early throw must not keep the process alive.
    timer.unref();
    setProgressRedraw(() => paint(true));
  }

  if (runMode === "json") {
    emitLog("info", "stage.start", { stage: options.label, total, unit: options.unit });
  }

  const close = (): void => {
    if (finished) return;
    finished = true;
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
    setProgressRedraw(undefined);
    if (active) {
      process.stderr.write(ENABLE_WRAP);
      removeExitHook?.();
      removeExitHook = undefined;
      cursorTo(process.stderr, 0);
      clearLine(process.stderr, 0);
      lastLine = "";
    }
  };

  return {
    close,
    update(value, nextItem) {
      if (finished) return;
      current = Math.max(0, Math.min(total, value));
      const changedItem = nextItem !== undefined && nextItem !== currentItem;
      if (nextItem !== undefined) currentItem = nextItem;

      if (runMode === "json") {
        const now = Date.now();
        if (current < total && lastJsonUpdate !== 0 && now - lastJsonUpdate < JSON_PROGRESS_INTERVAL) return;
        lastJsonUpdate = now;
        emitLog("info", "stage.progress", {
          stage: options.label,
          current,
          total,
          unit: options.unit,
          ...(currentItem !== undefined ? { item: currentItem } : {}),
        });
        return;
      }

      if (runMode !== "text" || !active) return;
      // The render loops are synchronous, so the repaint timer never gets a turn;
      // draw from update() as well, throttled unless the item forces a new line.
      if (changedItem || current === total || Date.now() - lastPaint >= REFRESH_MS) paint(true);
    },
    done() {
      if (finished) return;
      close();
      if (runMode === "off") return;
      const durationMs = Date.now() - started;
      if (runMode === "json") {
        emitLog("info", "stage.done", {
          stage: options.label,
          durationMs,
          count: current,
          total,
          unit: options.unit,
        });
        return;
      }
      process.stderr.write(`${indent}${options.label}: ${amount(current)} · ${formatDuration(durationMs)}\n`);
    },
  };
}
