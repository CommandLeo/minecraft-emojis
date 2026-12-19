import { Cache, temporaryCache, userCacheDir } from "#core/cache";
import { DEFAULT_MC_VERSION, DEFAULT_RESOURCE_PACKS, type PackSpec } from "#core/config";
import {
  configureLog,
  configureLogFromOptions,
  getLogMode,
  printBlankLine,
  printSection,
  printStep,
  printWarning,
  setStepWidth,
  type LogMode,
} from "#core/log";

import { inlinePackFiles } from "./inline.ts";
import { ensureModrinthPack } from "./modrinth.ts";
import { PackStack, dirPackFiles, findPackRoot, readPackMeta, type PackInfo } from "./package.ts";
import { ensureVanilla, resolveMcVersionInfo } from "./vanilla.ts";

export interface PackOverrides {
  mcVersion?: string;
  /** Cache directory; `null` uses a temporary cache, omitted uses the OS user cache. */
  cacheDir?: string | null;
  /** Pack names to leave out. The base pack cannot be skipped. */
  skip?: string[];
  /** Pack name -> version number, or "latest". */
  versions?: Record<string, string>;
  /** Extra disabled asset paths, keyed by pack name. */
  disable?: Array<{ pack: string; path: string }>;
  /** Extra enabled asset paths, keyed by pack name. */
  enable?: Array<{ pack: string; path: string }>;
  /** Resource pack specs replacing the defaults; vanilla is always appended as the base pack. */
  packs?: readonly PackSpec[];
  /** Re-resolve Modrinth versions against the API instead of reusing the cache. */
  refreshPacks?: boolean;
  /** Log mode; direct library calls default to `"off"`. */
  log?: LogMode;
  /** Print logs as JSON lines instead of text. */
  json?: boolean;
  /** Suppress logging; defaults to true for direct library calls. */
  silent?: boolean;
}

export interface PackSetup {
  cache: Cache;
  mcVersion: string;
  packs: PackInfo[];
  stack: PackStack;
  /** Closes open archives and removes a temporary cache. */
  dispose(): void;
}

function cloneSpecs(specs: readonly PackSpec[]): PackSpec[] {
  return specs.map(spec => ({
    ...spec,
    source: { ...spec.source },
    disable: [...(spec.disable ?? [])],
    ...(spec.enable !== undefined ? { enable: [...spec.enable] } : {}),
  }));
}

function vanillaPack(): PackSpec {
  return { name: "vanilla", source: { kind: "vanilla" }, base: true };
}

function localPack(spec: PackSpec & { source: { kind: "dir"; path: string } }): PackInfo {
  const path = findPackRoot(spec.source.path);
  const meta = readPackMeta(path);
  return {
    name: spec.name,
    path,
    files: dirPackFiles(path),
    source: "dir",
    base: spec.base ?? false,
    disable: spec.disable ?? [],
    ...(spec.enable !== undefined ? { enable: [...spec.enable] } : {}),
    format: meta?.pack_format,
    description: meta?.description,
  };
}

/** Resolves every configured pack, downloading and extracting what is missing. */
export async function ensurePacks(overrides: PackOverrides = {}): Promise<PackSetup> {
  const previousLogMode = getLogMode();
  const cache = overrides.cacheDir === null ? temporaryCache() : new Cache(overrides.cacheDir ?? userCacheDir());
  const packs: PackInfo[] = [];
  try {
    configureLogFromOptions({ log: overrides.log, silent: overrides.silent, json: overrides.json });
    const skipped = new Set(overrides.skip ?? []);

    const provided = cloneSpecs(overrides.packs ?? DEFAULT_RESOURCE_PACKS);
    let specs = [...provided, { ...vanillaPack(), ...(provided.some(spec => spec.base) ? { base: false } : {}) }];
    const names = new Set<string>();
    for (const spec of specs) {
      if (names.has(spec.name)) throw new Error(`duplicate pack name '${spec.name}'`);
      names.add(spec.name);
    }
    if (skipped.has("vanilla") || specs.some(spec => spec.base && skipped.has(spec.name))) {
      throw new Error("cannot skip the base pack; it defines the block list");
    }

    for (const spec of specs) {
      const version = overrides.versions?.[spec.name];
      if (version && spec.source.kind === "modrinth") spec.source.version = version;
    }

    const known = new Set(specs.map(spec => spec.name));
    for (const name of skipped) {
      if (!known.has(name)) printWarning(`unknown pack '${name}'`);
    }

    specs = specs.filter(spec => !skipped.has(spec.name));
    for (const extra of overrides.disable ?? []) {
      for (const spec of specs) {
        if (spec.name === extra.pack) (spec.disable ??= []).push(extra.path);
      }
      if (!specs.some(spec => spec.name === extra.pack)) {
        printWarning(`--disable: no pack named '${extra.pack}'`);
      }
    }
    for (const extra of overrides.enable ?? []) {
      for (const spec of specs) {
        if (spec.name === extra.pack) (spec.enable ??= []).push(extra.path);
      }
      if (!specs.some(spec => spec.name === extra.pack)) {
        printWarning(`--enable: no pack named '${extra.pack}'`);
      }
    }
    for (const name of Object.keys(overrides.versions ?? {})) {
      const spec = specs.find(candidate => candidate.name === name);
      if (!spec) printWarning(`pack version: no pack named '${name}'`);
      else if (spec.source.kind !== "modrinth") {
        printWarning(`pack version: '${name}' is not a Modrinth pack; ignored`);
      }
    }

    const resolved = await resolveMcVersionInfo(overrides.mcVersion ?? DEFAULT_MC_VERSION, cache);
    const mcVersion = resolved.id;

    printSection("Resource packs");
    setStepWidth(specs.map(spec => spec.name));
    for (const spec of specs) {
      let pack: PackInfo;
      if (spec.source.kind === "dir") {
        pack = localPack(spec as PackSpec & { source: { kind: "dir"; path: string } });
        printStep(spec.name, `local · ${pack.path}`);
      } else if (spec.source.kind === "vanilla") {
        const vanilla = await ensureVanilla(mcVersion, cache);
        pack = {
          ...vanilla,
          name: spec.name,
          base: spec.base ?? true,
          disable: spec.disable ?? [],
          ...(spec.enable !== undefined ? { enable: [...spec.enable] } : {}),
        };
      } else if (spec.source.kind === "inline") {
        printStep(spec.name, "built-in");
        pack = {
          name: spec.name,
          path: `inline:${spec.name}`,
          files: inlinePackFiles(spec.source),
          source: "inline",
          base: spec.base ?? false,
          disable: spec.disable ?? [],
          ...(spec.enable !== undefined ? { enable: [...spec.enable] } : {}),
          format: spec.source.meta?.pack_format,
          description: spec.source.meta?.description,
        };
      } else {
        pack = await ensureModrinthPack(
          {
            name: spec.name,
            disable: spec.disable,
            enable: spec.enable,
            project: spec.source.project,
            version: spec.source.version,
          },
          mcVersion,
          resolved.fallbacks,
          cache,
          overrides.refreshPacks ?? false,
        );
        pack.base = spec.base ?? false;
      }
      packs.push(pack);
    }

    printBlankLine();

    const stack = new PackStack(packs);
    let disposed = false;
    return {
      cache,
      mcVersion,
      packs,
      stack,
      dispose() {
        if (disposed) return;
        disposed = true;
        stack.close();
        cache.dispose();
        configureLog({ mode: previousLogMode });
      },
    };
  } catch (error) {
    for (const pack of packs) pack.files?.close?.();
    cache.dispose();
    configureLog({ mode: previousLogMode });
    throw error;
  }
}
