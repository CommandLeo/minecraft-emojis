import path from "node:path";

import type { Command } from "commander";

import { DEFAULT_MC_VERSION, DEFAULT_RESOURCE_PACKS, type PackSpec } from "#core/config";
import { configureLog, printHeader, type LogMode } from "#core/log";
import { buildEmojiRegistry, type EmojiRegistry } from "#emoji/registry";
import { renderEmoji, type RenderContext } from "#emoji/render";
import type { EmojiDef } from "#emoji/types";
import { ensurePacks } from "#packs/ensure";
import type { PackSetup } from "#packs/ensure";
import type { PackInfo } from "#packs/package";
import { PackResolver } from "#packs/resolver";

export interface PackCliOptions {
  version: string;
  cacheDir?: string;
  cache: boolean;
  pack?: string[];
  skipPack: string[];
  disable: string[];
  enable?: string[];
  defaultPacks?: boolean;
  refreshPacks?: boolean;
  log?: LogMode;
  silent?: boolean;
}

function collect(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

export function addPackOptions(command: Command): Command {
  return command
    .option("-v, --minecraft-version <version>", "Minecraft version", DEFAULT_MC_VERSION)
    .option("-c, --cache-dir <path>", "Cache directory (default: the system cache directory)")
    .option("--no-cache", "Download and extract into a temporary cache, removed on exit")
    .option("--pack <name=source>", "Add a pack: modrinth:project[@version] or dir:path (repeatable)", collect, [])
    .option("--skip-pack <name>", "Leave out a pack (repeatable)", collect, [])
    .option("--disable <pack:path>", "Disable an asset path or glob in a pack (repeatable)", collect, [])
    .option("--enable <pack:path>", "Allow only an asset path or glob in a pack (repeatable)", collect, [])
    .option("--no-default-packs", "Use only explicit packs plus vanilla")
    .option("--refresh-packs", "Re-resolve Modrinth pack versions instead of reusing the cache")
    .option("--silent", "Suppress all log output");
}

function parsePackSpecs(values: readonly string[] | undefined): PackSpec[] {
  const specs = new Map<string, PackSpec>();
  for (const value of values ?? []) {
    const separator = value.indexOf("=");
    if (separator <= 0) throw new Error(`--pack expects <name=source>, got "${value}"`);
    const name = value.slice(0, separator);
    if (specs.has(name)) throw new Error(`duplicate pack name '${name}'`);
    const source = value.slice(separator + 1);
    if (source.startsWith("dir:")) {
      const dir = source.slice("dir:".length);
      if (!dir) throw new Error(`--pack dir source needs a path, got "${value}"`);
      specs.set(name, { name, source: { kind: "dir", path: dir } });
      continue;
    }
    if (source.startsWith("modrinth:")) {
      const target = source.slice("modrinth:".length);
      const at = target.lastIndexOf("@");
      const project = at === -1 ? target : target.slice(0, at);
      const version = at === -1 ? undefined : target.slice(at + 1);
      if (!project) throw new Error(`--pack modrinth source needs a project, got "${value}"`);
      if (version === "") throw new Error(`--pack version is empty, got "${value}"`);
      specs.set(name, {
        name,
        source: { kind: "modrinth", project, ...(version === undefined ? {} : { version }) },
      });
      continue;
    }
    throw new Error(`--pack expects modrinth:project[@version] or dir:path, got "${value}"`);
  }
  return [...specs.values()];
}

function mergePackSpecs(explicit: readonly PackSpec[], defaults: readonly PackSpec[]): PackSpec[] {
  const overrides = new Map(explicit.map(spec => [spec.name, spec]));
  const defaultNames = new Set(defaults.map(spec => spec.name));
  const added = explicit.filter(spec => !defaultNames.has(spec.name));
  return [
    ...added,
    ...defaults.map(spec => {
      const override = overrides.get(spec.name);
      return override ? { ...spec, ...override } : spec;
    }),
  ];
}

function packPaths(values: string[] | undefined, label: string): Array<{ pack: string; path: string }> {
  const result: Array<{ pack: string; path: string }> = [];
  for (const value of values ?? []) {
    const index = value.indexOf(":");
    if (index <= 0) throw new Error(`${label} expects <pack:path>, got "${value}"`);
    result.push({ pack: value.slice(0, index), path: value.slice(index + 1) });
  }
  return result;
}

export interface Workspace {
  setup: PackSetup;
  resolver: PackResolver;
  registry: EmojiRegistry;
  context: RenderContext;
  dispose(): void;
}

export function logModeFor(options: Pick<PackCliOptions, "log" | "silent">, json = false): LogMode {
  if (options.log) return options.log;
  if (options.silent) return "off";
  return json ? "json" : "text";
}

/** Prints the run header before packs resolve; `--json` switches logs to JSON lines on stderr. */
export function beginRun(options: PackCliOptions & { json?: boolean }, title: string, detail?: string): void {
  configureLog({ mode: logModeFor(options, Boolean(options.json)) });
  printHeader(title, detail);
}

export async function openPacks(options: PackCliOptions, json = false): Promise<PackSetup> {
  configureLog({ mode: logModeFor(options, json) });
  const explicit = parsePackSpecs(options.pack);
  const defaults = options.defaultPacks === false ? [] : DEFAULT_RESOURCE_PACKS;
  const packs = mergePackSpecs(explicit, defaults);
  return ensurePacks({
    mcVersion: options.version,
    cacheDir: options.cache ? options.cacheDir : null,
    skip: options.skipPack,
    disable: packPaths(options.disable, "--disable"),
    enable: packPaths(options.enable, "--enable"),
    packs,
    refreshPacks: Boolean(options.refreshPacks),
    log: logModeFor(options, json),
    silent: options.silent ?? false,
  });
}

export async function openWorkspace(options: PackCliOptions, json = false): Promise<Workspace> {
  const setup = await openPacks(options, json);
  try {
    const resolver = new PackResolver(setup.stack);
    const registry = buildEmojiRegistry(resolver);
    return {
      setup,
      resolver,
      registry,
      context: { resolver, getEmoji: name => registry.get(name) },
      dispose: () => setup.dispose(),
    };
  } catch (error) {
    setup.dispose();
    throw error;
  }
}

export function splitList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map(part => part.trim())
    .filter(Boolean);
}

/** True when a name passes the `--only` / `--exclude` globs. */
export function matchesSelection(name: string, options: { only?: string; exclude?: string }): boolean {
  const only = splitList(options.only);
  if (only.length > 0 && !only.some(pattern => path.matchesGlob(name, pattern))) return false;
  const exclude = splitList(options.exclude);
  return !exclude.some(pattern => path.matchesGlob(name, pattern));
}

export interface SelectionOptions {
  primary?: boolean;
  items?: boolean;
  only?: string;
  exclude?: string;
}

export function selectDefs(
  registry: EmojiRegistry,
  names: string[],
  options: SelectionOptions,
): { defs: EmojiDef[]; missing: string[] } {
  if (names.length > 0) {
    const defs: EmojiDef[] = [];
    const missing: string[] = [];
    for (const name of names) {
      const def = registry.get(name);
      if (!def) missing.push(name);
      else if (matchesSelection(def.name, options)) defs.push(def);
    }
    return { defs, missing };
  }

  return {
    defs: registry.select({
      primary: options.primary,
      items: options.items,
      only: splitList(options.only),
      exclude: splitList(options.exclude),
    }),
    missing: [],
  };
}

export function parseSize(value: string): number {
  const size = Number(value);
  if (!Number.isInteger(size) || size < 1 || size > 1024) {
    throw new Error(`invalid size '${value}': expected an integer between 1 and 1024`);
  }
  return size;
}

export interface PackManifestEntry {
  name: string;
  version?: string;
  source: string;
  format?: number;
  disable: string[];
  enable?: string[];
}

/** Pack entries shared by both manifests. */
export function packManifest(packs: readonly PackInfo[]): PackManifestEntry[] {
  return packs.map(pack => ({
    name: pack.name,
    version: pack.version,
    source: pack.source,
    format: pack.format,
    disable: pack.disable,
    enable: pack.enable,
  }));
}

/** Relative paths for files inside the working directory, absolute paths otherwise. */
export function displayPath(file: string): string {
  const relative = path.relative(process.cwd(), file);
  return relative.startsWith("..") ? file : relative || ".";
}

export function renderDef(workspace: Workspace, def: EmojiDef, size: number, shading = false) {
  return renderEmoji(def, workspace.context, { size, shading });
}

type RenderActionOptions = Partial<PackCliOptions> & { json?: boolean };

/** Wires a render command, marking failures via the exit code for partial output. */
export function registerRenderAction<T extends RenderActionOptions>(
  command: Command,
  run: (names: string[], options: T & { silent: boolean }) => Promise<{ missing: string[]; errors: string[] }>,
): void {
  command.action(async (names: string[], options: T) => {
    try {
      const result = await run(names ?? [], { ...options, silent: options.silent ?? false });
      if (result.missing.length > 0 || result.errors.length > 0) process.exitCode = 1;
    } catch (error) {
      configureLog({ mode: logModeFor(options, Boolean(options.json)) });
      throw error;
    }
  });
}
