import { afterEach, describe, expect, test } from "bun:test";

import { configureLogFromOptions, formatDuration, getLogMode, setLogMode, setSilent, startProgress } from "#core/log";

let output = "";
let restore: (() => void) | undefined;

/** Captures stderr and forces the non-TTY branch unless `tty` is set. */
function capture(tty = false, width = 120): void {
  output = "";
  setSilent(false);
  const stream = process.stderr as { write: typeof process.stderr.write; isTTY?: boolean; columns?: number };
  const write = stream.write;
  const ttyDescriptor = Object.getOwnPropertyDescriptor(stream, "isTTY");
  const columns = Object.getOwnPropertyDescriptor(stream, "columns");
  stream.write = ((chunk: string) => {
    output += chunk;
    return true;
  }) as typeof stream.write;
  Object.defineProperty(stream, "isTTY", { value: tty || undefined, configurable: true });
  Object.defineProperty(stream, "columns", { value: width, configurable: true });
  restore = () => {
    stream.write = write;
    if (ttyDescriptor) Object.defineProperty(stream, "isTTY", ttyDescriptor);
    else delete stream.isTTY;
    if (columns) Object.defineProperty(stream, "columns", columns);
    else delete stream.columns;
  };
}

afterEach(() => {
  restore?.();
  restore = undefined;
  setSilent(false);
});

describe("log configuration", () => {
  test("library options default to off and can select a mode", () => {
    setSilent(false);
    configureLogFromOptions({});
    expect(getLogMode()).toBe("off");
    configureLogFromOptions({ log: "json" });
    expect(getLogMode()).toBe("json");
    configureLogFromOptions({ silent: false });
    expect(getLogMode()).toBe("text");
  });
});

describe("progress", () => {
  test("prints only a recap off a TTY", () => {
    capture();
    const progress = startProgress({ label: "emojis", total: 4, unit: "emojis" });
    for (let value = 1; value <= 4; value++) progress.update(value, `block_${value}`);
    progress.done();

    expect(output).toContain("emojis: 4 emojis · ");
    expect(output).not.toContain("0/4");
    expect(output).not.toContain("%");
    expect(output).not.toContain("\r");
  });

  test("close stops a bar without printing a recap", () => {
    capture(true);
    const progress = startProgress({ label: "download", total: 2, unit: "bytes" });
    progress.update(1);
    progress.close();
    progress.done();

    expect(output).toContain("\x1b[?7h");
    expect(output).not.toContain("download: 1 B");
  });

  test("reads byte counts as sizes", () => {
    capture();
    const progress = startProgress({ label: "download", total: 16 * 1024 * 1024, unit: "bytes" });
    progress.update(4 * 1024 * 1024);
    progress.done();

    expect(output).toContain("download: 4.0 MB · ");
  });

  test("draws one bar line on a TTY and leaves a recap", () => {
    capture(true);
    const progress = startProgress({ label: "emojis", total: 2, unit: "emojis", indent: 4 });
    progress.update(1, "oak_log");
    progress.done();

    expect(output).not.toContain("0/2 emojis\n");
    expect(output).toContain("    emojis");
    expect(output).toContain("█");
    expect(output).toContain("░");
    // Autowrap stays off for the whole bar run, not just each paint.
    expect(output.indexOf("\x1b[?7l")).toBeLessThan(output.indexOf("█"));
    expect(output.indexOf("\x1b[?7h")).toBeGreaterThan(output.lastIndexOf("█"));
    expect(output.split("\x1b[?7h")).toHaveLength(2);
    expect(output).toContain("50% 1/2 emojis · oak_log");
    expect(output.split("\x1b[1G").at(-1)).toContain("    emojis: 1 emojis · ");
  });

  test("paints from update without an item, for synchronous loops", () => {
    capture(true);
    const progress = startProgress({ label: "extract", total: 2, unit: "files" });
    progress.update(1);
    progress.update(2);
    progress.done();

    expect(output).toContain("100% 2/2 files");
    expect(output).toContain("█");
  });

  test("drops counts and label before overflowing a narrow terminal", () => {
    capture(true, 12);
    const progress = startProgress({ label: "files", total: 2, unit: "files" });
    progress.update(1, "entry");
    progress.done();

    expect(output).toContain(" 50%");
    expect(output).not.toContain("1/2 files");
  });

  test("json mode logs stage events instead of a bar", () => {
    capture();
    setLogMode("json");
    const progress = startProgress({ label: "emojis", total: 2, unit: "emojis" });
    progress.update(1, "oak_log");
    progress.update(2);
    progress.done();

    const events = output
      .trim()
      .split("\n")
      .map(line => JSON.parse(line) as Record<string, unknown>);
    expect(events.map(event => event.event)).toEqual(["stage.start", "stage.progress", "stage.progress", "stage.done"]);
    expect(events[0]).toMatchObject({ stage: "emojis", total: 2, unit: "emojis" });
    expect(events[1]).toMatchObject({ current: 1, total: 2, item: "oak_log" });
    expect(events[3]).toMatchObject({ stage: "emojis", count: 2, total: 2 });
    expect(output).not.toContain("█");
    expect(output).not.toContain("%");
  });

  test("silent drops every line", () => {
    capture();
    setSilent(true);
    const progress = startProgress({ label: "download", total: 10, unit: "bytes" });
    progress.update(5);
    progress.done();

    expect(output).toBe("");
  });
});

describe("formatDuration", () => {
  test("scales from sub-second to minutes", () => {
    expect(formatDuration(400)).toBe("<1s");
    expect(formatDuration(4200)).toBe("4.2s");
    expect(formatDuration(12_000)).toBe("12s");
    expect(formatDuration(65_000)).toBe("1m 5s");
  });
});
