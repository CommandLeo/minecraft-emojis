import fs from "node:fs";
import path from "node:path";

import type { ZipReader } from "#core/zip";

/** Files of one pack, rooted at its `assets/minecraft/` directory. */
export interface PackFiles {
  read(relative: string): Buffer | null;
  list(relativeDir: string): string[];
  meta(): PackMeta | undefined;
  /** Releases the underlying archive, when the pack is a zip. */
  close?(): void;
}

export interface PackInfo {
  name: string;
  /** Pack directory or archive file, for display and manifests. */
  path: string;
  /** Reader for the pack contents; a directory at `path` when omitted. */
  files?: PackFiles;
  version?: string;
  /** Human-readable source, such as "modrinth:redstone-tweaks" or "vanilla". */
  source: string;
  base: boolean;
  /** Paths or globs relative to assets/minecraft/ ignored in this pack. */
  disable: string[];
  /** Paths or globs allowed in this pack; other assets fall through when present. */
  enable?: string[];
  format?: number;
  description?: string;
}

export interface PackMeta {
  description?: string;
  pack_format?: number;
  min_format?: number;
  max_format?: number;
}

function matchesPath(relative: string, pattern: string): boolean {
  if (path.matchesGlob(relative, pattern)) return true;
  const prefix = pattern.endsWith("/") ? pattern : `${pattern}/`;
  return relative.startsWith(prefix);
}

export function isDisabled(relative: string, patterns: readonly string[]): boolean {
  return patterns.some(pattern => matchesPath(relative, pattern));
}

/** True when no allowlist is set, or the path matches one of its patterns. */
export function isEnabled(relative: string, patterns: readonly string[] | undefined): boolean {
  return patterns === undefined || patterns.some(pattern => matchesPath(relative, pattern));
}

/** True for a plain single file stem (no directory traversal). */
export function isPackName(name: string): boolean {
  return name.length > 0 && name !== "." && name !== ".." && !name.includes("/") && !name.includes("\\");
}

function isWithin(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/** Resolves a pack-relative path and rejects anything outside the pack root. */
function resolveWithin(root: string, relative: string): string | null {
  const file = path.resolve(root, relative);
  return isWithin(root, file) ? file : null;
}

function parsePackMeta(buffer: Buffer | null): PackMeta | undefined {
  if (!buffer) return undefined;
  try {
    return (JSON.parse(buffer.toString("utf-8")) as { pack?: PackMeta }).pack;
  } catch {
    return undefined;
  }
}

export function dirPackFiles(root: string): PackFiles {
  const assets = path.join(root, "assets", "minecraft");
  let realAssets: string | null | undefined;
  const canonicalAssets = (): string | null => {
    if (realAssets !== undefined) return realAssets;
    realAssets = null;
    try {
      const realRoot = fs.realpathSync(root);
      const resolved = fs.realpathSync(assets);
      if (isWithin(realRoot, resolved)) realAssets = resolved;
    } catch {
      // Missing assets directory: reads/listings below return empty values.
    }
    return realAssets;
  };
  const resolveReal = (relative: string): string | null => {
    const file = resolveWithin(assets, relative);
    const rootDir = canonicalAssets();
    if (!file || !rootDir) return null;
    try {
      const real = fs.realpathSync(file);
      return isWithin(rootDir, real) ? real : null;
    } catch {
      return null;
    }
  };
  return {
    read(relative) {
      try {
        const file = resolveReal(relative);
        return file && fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
      } catch {
        return null;
      }
    },
    list(relativeDir) {
      try {
        const dir = resolveReal(relativeDir);
        if (!dir) return [];
        return fs
          .readdirSync(dir, { withFileTypes: true })
          .filter(entry => {
            if (entry.isFile()) return true;
            if (!entry.isSymbolicLink()) return false;
            try {
              const file = resolveReal(path.join(relativeDir, entry.name));
              return file !== null && fs.statSync(file).isFile();
            } catch {
              return false;
            }
          })
          .map(entry => entry.name);
      } catch {
        return [];
      }
    },
    meta: () => readPackMeta(root),
  };
}

/** Handles packs zipped with one extra top-level directory. */
function zipPackRoot(entries: readonly string[]): string {
  if (entries.includes("pack.mcmeta")) return "";
  const roots = new Set<string>();
  for (const name of entries) {
    const match = /^([^/]+)\/pack\.mcmeta$/.exec(name);
    if (match?.[1]) roots.add(`${match[1]}/`);
  }
  return roots.size === 1 ? ([...roots][0] as string) : "";
}

/** Reads a pack out of an open archive, optionally forcing its root prefix. */
export function zipPackFiles(zip: ZipReader, prefix = zipPackRoot(zip.entries)): PackFiles {
  const assets = `${prefix}assets/minecraft/`;
  const meta = parsePackMeta(zip.read(`${prefix}pack.mcmeta`));
  return {
    read: relative => zip.read(`${assets}${relative}`),
    list: relativeDir => zip.list(`${assets}${relativeDir}`),
    meta: () => meta,
    close: () => zip.close(),
  };
}

/**
 * Resource packs are stacked in priority order: the first pack containing an
 * asset wins. Paths are relative to `assets/minecraft/`.
 */
export class PackStack {
  private readonly readers = new Map<PackInfo, PackFiles>();
  private readonly jsonCache = new Map<string, unknown | null>();

  constructor(readonly packs: PackInfo[]) {}

  private files(pack: PackInfo): PackFiles {
    if (pack.files) return pack.files;
    let files = this.readers.get(pack);
    if (!files) {
      files = dirPackFiles(pack.path);
      this.readers.set(pack, files);
    }
    return files;
  }

  read(relative: string): Buffer | null {
    for (const pack of this.packs) {
      if (!isEnabled(relative, pack.enable) || isDisabled(relative, pack.disable)) continue;
      const buffer = this.files(pack).read(relative);
      if (buffer) return buffer;
    }
    return null;
  }

  json<T>(relative: string): T | null {
    if (this.jsonCache.has(relative)) return (this.jsonCache.get(relative) ?? null) as T | null;
    const buffer = this.read(relative);
    let value: T | null = null;
    if (buffer) {
      try {
        value = JSON.parse(buffer.toString("utf-8")) as T;
      } catch {
        value = null;
      }
    }
    this.jsonCache.set(relative, value);
    return value;
  }

  /** Union of file names in a directory across packs. Earlier packs shadow later ones. */
  list(relativeDir: string): Map<string, PackInfo> {
    const result = new Map<string, PackInfo>();
    for (const pack of this.packs) {
      for (const name of this.files(pack).list(relativeDir)) {
        const relative = `${relativeDir}/${name}`;
        if (!isEnabled(relative, pack.enable) || isDisabled(relative, pack.disable)) continue;
        if (!result.has(name)) result.set(name, pack);
      }
    }
    return result;
  }

  basePack(): PackInfo {
    const base = this.packs.find(pack => pack.base);
    if (base) return base;
    const last = this.packs.at(-1);
    if (!last) throw new Error("no resource packs configured");
    return last;
  }

  /** Closes every open archive; local directory packs have nothing to release. */
  close(): void {
    for (const pack of this.packs) this.files(pack).close?.();
  }

  /** Sorted file stems in a base-pack directory, such as `blockstates` or `items`. */
  baseAssetNames(relativeDir: string): string[] {
    const pack = this.basePack();
    return this.files(pack)
      .list(relativeDir)
      .filter(name => name.endsWith(".json"))
      .filter(name => {
        const relative = `${relativeDir}/${name}`;
        return isEnabled(relative, pack.enable) && !isDisabled(relative, pack.disable);
      })
      .map(name => name.slice(0, -".json".length))
      .toSorted();
  }
}

/** Handles pack directories with one extra top-level directory. */
export function findPackRoot(dir: string): string {
  if (!fs.existsSync(dir)) throw new Error(`pack directory not found: ${dir}`);
  if (fs.existsSync(path.join(dir, "pack.mcmeta"))) return dir;
  const children = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => path.join(dir, entry.name))
    .filter(child => fs.existsSync(path.join(child, "pack.mcmeta")));
  return children.length === 1 ? (children[0] as string) : dir;
}

export function readPackMeta(dir: string): PackMeta | undefined {
  const file = path.join(dir, "pack.mcmeta");
  if (!fs.existsSync(file)) return undefined;
  try {
    return parsePackMeta(fs.readFileSync(file));
  } catch {
    return undefined;
  }
}
