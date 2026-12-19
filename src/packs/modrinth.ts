import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { Cache, readJson, writeJson } from "#core/cache";
import { downloadFile, fetchJson } from "#core/download";
import { formatBytes, printDetail, printStep } from "#core/log";
import { openZip } from "#core/zip";

import { isPackName, zipPackFiles, type PackFiles, type PackInfo } from "./package.ts";
import { warnIfIncompatible } from "./vanilla.ts";

const API = "https://api.modrinth.com/v2";

interface ModrinthFile {
  url: string;
  filename: string;
  primary: boolean;
  size: number;
  hashes: { sha1: string; sha512: string };
}

interface ModrinthVersion {
  id: string;
  version_number: string;
  name: string;
  game_versions: string[];
  loaders: string[];
  date_published: string;
  files: ModrinthFile[];
}

interface SourceInfo {
  project: string;
  version: string;
  version_id: string;
  game_versions: string[];
  url: string;
  sha1: string;
  pack_format?: number;
  description?: string;
}

interface CachedSource {
  zip: string;
  info: SourceInfo;
}

async function versions(project: string): Promise<ModrinthVersion[]> {
  return fetchJson<ModrinthVersion[]>(`${API}/project/${encodeURIComponent(project)}/version`);
}

function newest(list: ModrinthVersion[]): ModrinthVersion | undefined {
  return list.toSorted((a, b) => b.date_published.localeCompare(a.date_published))[0];
}

function pickVersion(
  list: ModrinthVersion[],
  pinned: string | undefined,
  mcVersion: string,
  fallbacks: readonly string[],
): ModrinthVersion {
  if (pinned && pinned !== "latest") {
    const exact = list.find(version => version.version_number === pinned || version.id === pinned);
    if (!exact) {
      throw new Error(
        `Modrinth version '${pinned}' not found. Available: ${list
          .map(version => version.version_number)
          .toReversed()
          .join(", ")}`,
      );
    }
    return exact;
  }

  for (const candidate of [mcVersion, ...fallbacks]) {
    const compatible = list.filter(version => version.game_versions.includes(candidate));
    const chosen = newest(compatible);
    if (chosen) return chosen;
  }

  const chosen = newest(list);
  if (!chosen) throw new Error("no versions published for this project");
  return chosen;
}

function cachedArchiveValid(zip: string, expectedSha1: string | undefined): boolean {
  if (!expectedSha1) return true;
  try {
    const actual = crypto.createHash("sha1").update(fs.readFileSync(zip)).digest("hex");
    return actual.toLowerCase() === expectedSha1.toLowerCase();
  } catch {
    return false;
  }
}

function cachedSource(
  cache: Cache,
  project: string,
  version: string | undefined,
  compatible: readonly string[],
): CachedSource | undefined {
  const root = cache.file("packs", project);
  if (!fs.existsSync(root)) return undefined;

  const entries: CachedSource[] = [];
  for (const name of fs.readdirSync(root)) {
    const dir = path.join(root, name);
    const zip = path.join(dir, "pack.zip");
    const info = readJson<SourceInfo>(path.join(dir, "source.json"));
    if (!info || !fs.existsSync(zip)) continue;
    entries.push({ zip, info });
  }

  const valid = (entry: CachedSource): boolean => cachedArchiveValid(entry.zip, entry.info.sha1);
  const pinned = version && version !== "latest";
  if (pinned) {
    return entries.find(entry => (entry.info.version === version || entry.info.version_id === version) && valid(entry));
  }

  // An exact game version wins over a snapshot fallback, and a newer cached pack
  // wins over an older one, matching what a fresh resolve would download.
  // shortcut: version numbers stand in for publication dates; add date_published
  // to SourceInfo if a project's versions ever stop sorting that way.
  const sorted = entries.toSorted((a, b) => b.info.version.localeCompare(a.info.version, undefined, { numeric: true }));
  for (const target of compatible) {
    const entry = sorted.find(candidate => candidate.info.game_versions.includes(target) && valid(candidate));
    if (entry) return entry;
  }
  // A cached pack that predates the selected version is still usable: reuse it with the
  // caller's warning instead of requiring the API. --refresh-packs re-resolves.
  return sorted.find(valid);
}

function toPackInfo(
  spec: { name: string; disable?: string[]; enable?: string[] },
  cached: CachedSource,
  files: PackFiles,
): PackInfo {
  const meta = files.meta();
  return {
    name: spec.name,
    path: cached.zip,
    files,
    version: cached.info.version,
    source: `modrinth:${cached.info.project}`,
    base: false,
    disable: spec.disable ?? [],
    ...(spec.enable !== undefined ? { enable: [...spec.enable] } : {}),
    format: meta?.pack_format ?? cached.info.pack_format,
    description: meta?.description ?? cached.info.description,
  };
}

async function openCached(
  spec: { name: string; disable?: string[]; enable?: string[] },
  cached: CachedSource,
): Promise<PackInfo> {
  const zip = await openZip(cached.zip);
  return toPackInfo(spec, cached, zipPackFiles(zip));
}

/**
 * Downloads and caches a Modrinth project as `pack.zip`. The resolved version is
 * recorded in `source.json`, so later runs use the cache without touching the API.
 */
export async function ensureModrinthPack(
  spec: { name: string; disable?: string[]; enable?: string[]; project: string; version?: string },
  mcVersion: string,
  fallbacks: readonly string[],
  cache: Cache,
  refresh = false,
): Promise<PackInfo> {
  if (!/^[A-Za-z0-9_-]+$/.test(spec.project)) {
    throw new Error(`invalid Modrinth project '${spec.project}': expected letters, digits, '-' or '_'`);
  }
  const cached = refresh ? undefined : cachedSource(cache, spec.project, spec.version, [mcVersion, ...fallbacks]);
  if (cached) {
    warnIfIncompatible(spec.name, cached.info.version, cached.info.game_versions, mcVersion);
    printStep(spec.name, `cached · ${cached.info.version}`);
    return openCached(spec, cached);
  }

  printStep(spec.name, "resolving");
  const list = await versions(spec.project);
  const version = pickVersion(list, spec.version, mcVersion, fallbacks);
  if (!isPackName(version.version_number)) {
    throw new Error(
      `invalid Modrinth version '${version.version_number}' for ${spec.project}: expected a safe directory name`,
    );
  }
  warnIfIncompatible(spec.name, version.version_number, version.game_versions, mcVersion);

  // A refresh can still resolve to a version that is already cached.
  const existing = cachedSource(cache, spec.project, version.version_number, []);
  if (existing) {
    printStep(spec.name, `cached · ${existing.info.version}`);
    return openCached(spec, existing);
  }

  const file = version.files.find(candidate => candidate.primary) ?? version.files[0];
  if (!file) throw new Error(`${spec.project} ${version.version_number} has no downloadable file`);

  const dir = cache.file("packs", spec.project, version.version_number);
  fs.mkdirSync(dir, { recursive: true });
  const zip = path.join(dir, "pack.zip");

  printStep(spec.name, `${version.version_number} · ${formatBytes(file.size)}`);
  await downloadFile(file.url, zip, {
    item: spec.name,
    total: file.size,
    expectedSha1: file.hashes.sha1,
  });

  const archive = await openZip(zip);
  const files = zipPackFiles(archive);
  const meta = files.meta();
  const info: SourceInfo = {
    project: spec.project,
    version: version.version_number,
    version_id: version.id,
    game_versions: version.game_versions,
    url: file.url,
    sha1: file.hashes.sha1,
    pack_format: meta?.pack_format,
    description: meta?.description,
  };
  writeJson(path.join(dir, "source.json"), info);
  printDetail(zip);
  return toPackInfo(spec, { zip, info }, files);
}
