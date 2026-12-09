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
  format?: number;
  description?: string;
}

export interface PackMeta {
  description?: string;
  pack_format?: number;
  min_format?: number;
  max_format?: number;
}

export function isDisabled(relative: string, patterns: string[]): boolean {
  for (const pattern of patterns) {
    if (path.matchesGlob(relative, pattern)) return true;
    const prefix = pattern.endsWith("/") ? pattern : `${pattern}/`;
    if (relative.startsWith(prefix)) return true;
  }
  return false;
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
  return {
    read(relative) {
      try {
        const file = path.join(assets, relative);
        return fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
      } catch {
        return null;
      }
    },
    list(relativeDir) {
      try {
        return fs
          .readdirSync(path.join(assets, relativeDir), { withFileTypes: true })
          .filter(entry => entry.isFile())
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
      if (isDisabled(relative, pack.disable)) continue;
      const buffer = this.files(pack).read(relative);
      if (buffer) return buffer;
    }
    return null;
  }

  json<T>(relative: string): T | null {
    const buffer = this.read(relative);
    if (!buffer) return null;
    try {
      return JSON.parse(buffer.toString("utf-8")) as T;
    } catch {
      return null;
    }
  }

  /** Union of file names in a directory across packs. Earlier packs shadow later ones. */
  list(relativeDir: string): Map<string, PackInfo> {
    const result = new Map<string, PackInfo>();
    for (const pack of this.packs) {
      for (const name of this.files(pack).list(relativeDir)) {
        const relative = `${relativeDir}/${name}`;
        if (isDisabled(relative, pack.disable)) continue;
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
    return this.files(this.basePack())
      .list(relativeDir)
      .filter(name => name.endsWith(".json"))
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
