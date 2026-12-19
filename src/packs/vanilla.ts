import crypto from "node:crypto";
import fs from "node:fs";

import { Cache, readJson, writeJson } from "#core/cache";
import { downloadFile, fetchJson } from "#core/download";
import { formatBytes, printDetail, printStep, printWarning } from "#core/log";
import { openZip } from "#core/zip";

import { zipPackFiles, type PackInfo } from "./package.ts";

const MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

interface VersionManifest {
  latest: { release: string; snapshot: string };
  versions: Array<{ id: string; type: string; url: string; sha1: string; time: string; releaseTime: string }>;
}

interface TimedVersion {
  id: string;
  type: string;
  releaseTime: string;
}

export interface ResolvedMcVersion {
  id: string;
  /** Full releases to try for packs when the selected version is a snapshot. */
  fallbacks: string[];
}

interface VersionPackage {
  id: string;
  downloads: {
    client?: { url: string; sha1: string; size: number };
  };
}

function manifestPath(cache: Cache): string {
  return cache.file("version_manifest_v2.json");
}

/** Moving versions re-check the manifest, but not more than once an hour. */
const MANIFEST_MAX_AGE_MS = 60 * 60 * 1000;

async function loadManifest(cache: Cache, maxAgeMs = Number.POSITIVE_INFINITY): Promise<VersionManifest> {
  const file = manifestPath(cache);
  const cached = readJson<VersionManifest>(file);
  if (cached) {
    const stats = fs.statSync(file, { throwIfNoEntry: false });
    if (stats && Date.now() - stats.mtimeMs < maxAgeMs) return cached;
  }

  try {
    const manifest = await fetchJson<VersionManifest>(MANIFEST_URL);
    writeJson(file, manifest);
    return manifest;
  } catch (error) {
    if (!cached) throw error;
    printWarning("could not refresh the Minecraft version manifest; using the cached copy");
    return cached;
  }
}

/** Version names that follow new releases; their manifest entry may change. */
export function isMovingVersion(version: string): boolean {
  return version === "latest" || version === "release" || version === "snapshot";
}

async function findVersion(
  cache: Cache,
  version: string | undefined,
): Promise<{ id: string; entry: VersionManifest["versions"][number]; manifest: VersionManifest }> {
  const requested = (version ?? "latest").toLowerCase();
  let manifest = await loadManifest(cache, isMovingVersion(requested) ? MANIFEST_MAX_AGE_MS : undefined);
  const id =
    requested === "latest" || requested === "release"
      ? manifest.latest.release
      : requested === "snapshot"
        ? manifest.latest.snapshot
        : version;

  const find = (value: string) => manifest.versions.find(entry => entry.id.toLowerCase() === value.toLowerCase());
  let entry = id ? find(id) : undefined;
  if (!entry) {
    // The cached manifest may predate a new release; try the live one once.
    manifest = await loadManifest(cache, 0);
    entry = id ? find(id) : undefined;
  }
  if (!entry) {
    throw new Error(`Minecraft version '${version}' not found in the Mojang manifest`);
  }
  return { id: entry.id, entry, manifest };
}

/**
 * Full releases to try for a snapshot: the release it leads to first, then the
 * closest release before it. Releases keep getting added, so a snapshot may
 * gain a better match later.
 */
export function fallbackReleases(entry: TimedVersion, versions: readonly TimedVersion[]): string[] {
  if (entry.type !== "snapshot") return [];
  const snapshotTime = Date.parse(entry.releaseTime);
  if (Number.isNaN(snapshotTime)) return [];

  let next: TimedVersion | undefined;
  let previous: TimedVersion | undefined;
  for (const version of versions) {
    if (version.type !== "release" || version.id === entry.id) continue;
    const time = Date.parse(version.releaseTime);
    if (Number.isNaN(time)) continue;
    if (time > snapshotTime && (!next || time < Date.parse(next.releaseTime))) next = version;
    if (time <= snapshotTime && (!previous || time > Date.parse(previous.releaseTime))) previous = version;
  }

  return [next?.id, previous?.id].filter((id): id is string => id !== undefined);
}

export async function resolveMcVersionInfo(version: string | undefined, cache: Cache): Promise<ResolvedMcVersion> {
  const { id, entry, manifest } = await findVersion(cache, version);
  return { id, fallbacks: fallbackReleases(entry, manifest.versions) };
}

function jarHashPath(jar: string): string {
  return `${jar}.sha1`;
}

function cachedJarMatches(jar: string): boolean {
  let expected: string;
  try {
    expected = fs.readFileSync(jarHashPath(jar), "utf8").trim();
  } catch (error) {
    // Caches created before sidecar hashes existed have no expected hash to compare.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return true;
    return false;
  }
  if (!expected) return false;
  try {
    const actual = crypto.createHash("sha1").update(fs.readFileSync(jar)).digest("hex");
    return actual === expected.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Downloads the client JAR for a version into the shared `jars/` layout and reads
 * the resource pack straight out of it. The JAR and its recorded SHA1 sidecar are
 * the only cached files.
 */
export async function ensureVanilla(version: string | undefined, cache: Cache): Promise<PackInfo> {
  const { id, entry } = await findVersion(cache, version);
  const jar = cache.file("jars", id, "client.jar");
  const hashFile = jarHashPath(jar);

  const downloadJar = async (): Promise<void> => {
    const pkg = await fetchJson<VersionPackage>(entry.url);
    const client = pkg.downloads.client;
    if (!client) throw new Error(`Minecraft ${id} has no client download`);
    printStep("client.jar", `${id} · ${formatBytes(client.size)}`);
    await downloadFile(client.url, jar, {
      item: "client.jar",
      total: client.size,
      expectedSha1: client.sha1,
    });
    fs.writeFileSync(hashFile, `${client.sha1.toLowerCase()}\n`);
    printDetail(jar);
  };

  let downloaded = false;
  const hadCachedJar = fs.existsSync(jar);
  if (!hadCachedJar) {
    await downloadJar();
    downloaded = true;
  } else if (!cachedJarMatches(jar)) {
    printWarning("cached client.jar failed its hash check; downloading it again");
    fs.rmSync(jar, { force: true });
    fs.rmSync(hashFile, { force: true });
    await downloadJar();
    downloaded = true;
  } else {
    printStep("client.jar", `cached · ${formatBytes(fs.statSync(jar).size)}`);
  }

  let zip;
  try {
    zip = await openZip(jar);
  } catch (error) {
    if (downloaded) {
      fs.rmSync(jar, { force: true });
      fs.rmSync(hashFile, { force: true });
      throw error;
    }
    printWarning(`cached client.jar could not be opened; downloading it again`);
    fs.rmSync(jar, { force: true });
    fs.rmSync(hashFile, { force: true });
    await downloadJar();
    try {
      zip = await openZip(jar);
    } catch (retryError) {
      fs.rmSync(jar, { force: true });
      fs.rmSync(hashFile, { force: true });
      throw retryError;
    }
  }
  const files = zipPackFiles(zip, "");
  let format: number | undefined;
  const versionJson = zip.read("version.json");
  if (versionJson) {
    try {
      format = (JSON.parse(versionJson.toString("utf-8")) as { pack_version?: { resource_major?: number } })
        .pack_version?.resource_major;
    } catch {
      // ignore an unreadable version.json
    }
  }

  const meta = files.meta();
  return {
    name: "vanilla",
    path: jar,
    files,
    version: id,
    source: "vanilla",
    base: true,
    disable: [],
    format,
    description: meta?.description ?? `Minecraft ${id}`,
  };
}

const RELEASE_ID = /^\d+(?:\.\d+)*$/;

/** The highest listed version, preferring release ids over snapshots and pre-releases. */
export function latestGameVersion(gameVersions: readonly string[]): string | undefined {
  const releases = gameVersions.filter(id => RELEASE_ID.test(id));
  const pool = releases.length > 0 ? releases : gameVersions;
  return pool.toSorted((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1);
}

/** Warns when a pinned pack was not published for the selected game version. */
export function warnIfIncompatible(name: string, version: string, gameVersions: string[], mcVersion: string): void {
  if (!gameVersions.includes(mcVersion)) {
    const latest = latestGameVersion(gameVersions);
    printWarning(
      `${name} ${version} does not list Minecraft ${mcVersion}` +
        ` (latest supported: ${latest ?? "unknown"}); rendering anyway`,
    );
  }
}
