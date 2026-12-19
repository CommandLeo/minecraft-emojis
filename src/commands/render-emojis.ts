import fs from "node:fs";
import path from "node:path";

import type { Command } from "commander";

import { userCacheDir } from "#core/cache";
import { APP_VERSION, DEFAULT_MC_VERSION, DEFAULT_SIZE } from "#core/config";
import {
  configureLog,
  formatCount,
  formatDuration,
  getLogMode,
  printStep,
  printWarning,
  startProgress,
} from "#core/log";
import { EmptyRenderError } from "#emoji/render";

import {
  addPackOptions,
  beginRun,
  displayPath,
  logModeFor,
  openWorkspace,
  packManifest,
  parseSize,
  renderDef,
  selectDefs,
  splitList,
  type PackCliOptions,
  type PackManifestEntry,
} from "./shared.ts";

export interface RenderCliOptions extends Partial<PackCliOptions> {
  /** Output root. Omit to render in memory and skip all writes. */
  out?: string;
  size: string;
  shading?: boolean;
  primary?: boolean;
  items?: boolean;
  clean?: boolean;
  only?: string;
  exclude?: string;
  json?: boolean;
}

export interface ManifestEmoji {
  name: string;
  block?: string;
  state?: Record<string, string>;
  view: string;
}

export interface RenderedEmoji extends ManifestEmoji {
  /** PNG bytes. Present only when `out` is omitted. */
  png?: Buffer;
}

export interface RenderManifest {
  version: string;
  minecraft: string;
  size: number;
  shading: boolean;
  primary: boolean;
  only: string | null;
  exclude: string | null;
  packs: PackManifestEntry[];
  emojis: ManifestEmoji[];
  primaryEmojis: Record<string, string>;
  itemEmojis: Record<string, string>;
  skipped: Array<{ block?: string; name?: string; reason: string }>;
}

export interface RenderResult {
  rendered: RenderedEmoji[];
  skipped: Array<{ block?: string; name?: string; reason: string }>;
  /** Names that did not match an emoji. */
  missing: string[];
  /** Render failures, as `<name>: <message>`. */
  errors: string[];
  /** Manifest for this run; not written when `out` is omitted. */
  manifest: RenderManifest;
}

export async function runRender(names: string[], options: RenderCliOptions): Promise<RenderResult> {
  const previousLogMode = getLogMode();
  try {
    const started = Date.now();
    const size = parseSize(options.size);
    const packOptions: PackCliOptions = {
      version: options.version ?? DEFAULT_MC_VERSION,
      cacheDir: options.cacheDir ?? userCacheDir(),
      cache: options.cache ?? true,
      pack: options.pack,
      skipPack: options.skipPack ?? [],
      disable: options.disable ?? [],
      enable: options.enable ?? [],
      defaultPacks: options.defaultPacks,
      refreshPacks: options.refreshPacks,
      log: options.log,
      silent: options.silent ?? true,
    };
    beginRun({ ...packOptions, json: options.json }, "Minecraft Emojis", `${size}px`);
    const workspace = await openWorkspace(packOptions, Boolean(options.json));
    try {
      const { defs, missing } = selectDefs(workspace.registry, names, options);
      for (const name of missing) printWarning(`unknown emoji '${name}'`);

      const root = options.out === undefined ? undefined : path.resolve(options.out);
      const emojiDir = root === undefined ? undefined : path.join(root, "emojis");
      if (emojiDir !== undefined) fs.mkdirSync(emojiDir, { recursive: true });

      // A primary run replaces the full set; --clean also clears a narrowed run.
      const cleared = options.clean || (options.primary && names.length === 0);
      const replace = cleared && defs.length > 0;
      if (root !== undefined && emojiDir !== undefined && replace) {
        for (const file of fs.readdirSync(emojiDir)) {
          if (file.endsWith(".png")) fs.unlinkSync(path.join(emojiDir, file));
        }
        // The contact sheet for the old set would be stale too.
        for (const file of ["sheet.png", "sheet.json"]) fs.rmSync(path.join(root, file), { force: true });
      }

      const rendered: RenderedEmoji[] = [];
      const manifestEmojis: ManifestEmoji[] = [];
      const skipped: Array<{ block?: string; name?: string; reason: string }> = [];
      const errors: string[] = [];
      const failures: Array<{ name: string; reason: string }> = [];

      const progress = startProgress({ label: "emojis", total: defs.length, unit: "emojis" });
      for (const [index, def] of defs.entries()) {
        try {
          const image = renderDef(workspace, def, size, options.shading);
          const file = emojiDir === undefined ? undefined : path.join(emojiDir, `${def.name}.png`);
          if (file !== undefined) fs.writeFileSync(file, image.png);
          const entry: ManifestEmoji = {
            name: def.name,
            block: def.kind === "block" ? def.block : undefined,
            state: def.kind === "block" ? def.state : undefined,
            view: image.view,
          };
          manifestEmojis.push(entry);
          rendered.push(file === undefined ? { ...entry, png: image.png } : entry);
        } catch (error) {
          if (error instanceof EmptyRenderError) {
            skipped.push({ name: def.name, reason: "nothing visible from side or top" });
          } else {
            const message = error instanceof Error ? error.message : String(error);
            errors.push(`${def.name}: ${message}`);
            failures.push({ name: def.name, reason: message });
            printWarning(`${def.name}: ${message}`);
          }
        }
        progress.update(index + 1, def.name);
      }
      progress.done();

      const minecraft = workspace.setup.mcVersion;
      const primaryEmojis = Object.fromEntries(workspace.registry.primaryEmojis);
      const itemEmojis = Object.fromEntries(workspace.registry.itemEmojis);
      const manifest: RenderManifest = {
        version: APP_VERSION,
        minecraft,
        size,
        shading: Boolean(options.shading),
        primary: Boolean(options.primary),
        only: options.only ?? null,
        exclude: options.exclude ?? null,
        packs: packManifest(workspace.setup.packs),
        emojis: manifestEmojis,
        primaryEmojis,
        itemEmojis,
        skipped: [...workspace.registry.skipped.map(skip => ({ ...skip })), ...skipped, ...failures],
      };
      // A narrowed run leaves the full manifest alone; it describes the last directory-clearing run.
      const complete =
        replace ||
        (names.length === 0 &&
          splitList(options.only).length === 0 &&
          splitList(options.exclude).length === 0 &&
          !options.primary);
      if (root !== undefined && complete) {
        fs.writeFileSync(path.join(root, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
      }

      printStep("minecraft", minecraft);
      printStep(
        "emojis",
        emojiDir === undefined
          ? `${formatCount(rendered.length)} rendered in memory`
          : `${formatCount(rendered.length)} written to ${displayPath(emojiDir)}`,
      );
      printStep("skipped", formatCount(skipped.length + failures.length));
      if (workspace.registry.skipped.length > 0) {
        printStep("unrenderable", `${formatCount(workspace.registry.skipped.length)} blocks (in manifest)`);
      }
      printStep(
        "manifest",
        root === undefined
          ? "manifest not written"
          : complete
            ? displayPath(path.join(root, "manifest.json"))
            : "unchanged (narrowed run)",
      );
      printStep("total", formatDuration(Date.now() - started));

      return { rendered, skipped, missing, errors, manifest };
    } finally {
      workspace.dispose();
    }
  } finally {
    configureLog({ mode: previousLogMode });
  }
}

export function registerRenderEmojis(program: Command): void {
  const command = addPackOptions(
    program
      .command("render-emojis [names...]")
      .description("Render emojis; all by default")
      .option("-o, --out <dir>", "Output root directory", "out")
      .option("-s, --size <px>", "Output edge length in pixels", String(DEFAULT_SIZE))
      .option("--shading", "Apply Minecraft's per-face light factors")
      .option("--primary", "Render only one primary emoji per block")
      .option("--items", "With --primary, also include item sprite emojis")
      .option("--clean", "Remove existing PNGs in <out>/emojis first")
      .option("--only <patterns>", "Comma-separated name globs to keep")
      .option("--exclude <patterns>", "Comma-separated name globs to drop")
      .option("--json", "Print logs as JSON lines"),
  );

  command.action(async (names: string[], options: RenderCliOptions) => {
    try {
      const result = await runRender(names ?? [], { ...options, silent: options.silent ?? false });
      if (result.missing.length > 0 || result.errors.length > 0) process.exitCode = 1;
    } catch (error) {
      configureLog({ mode: logModeFor(options, Boolean(options.json)) });
      throw error;
    }
  });
}
