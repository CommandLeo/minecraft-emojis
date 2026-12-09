import { afterAll, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Cache } from "#core/cache";
import { setSilent } from "#core/log";
import { openZip } from "#core/zip";
import { loadModel } from "#packs/model";
import { ensureModrinthPack } from "#packs/modrinth";
import { PackStack, findPackRoot, isDisabled, zipPackFiles, type PackInfo } from "#packs/package";
import { fallbackReleases, isMovingVersion, latestGameVersion } from "#packs/vanilla";

import { writeZip } from "../helpers/zip.ts";

const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

function makePack(name: string, files: Record<string, string>): PackInfo {
  const root = tempDir(`minecraft-emojis-${name}-`);
  fs.writeFileSync(path.join(root, "pack.mcmeta"), JSON.stringify({ pack: { pack_format: 88 } }));
  for (const [relative, contents] of Object.entries(files)) {
    const file = path.join(root, "assets", "minecraft", relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, contents);
  }
  return { name, path: root, source: "test", base: false, disable: [], version: "test" };
}

async function zipPack(name: string, entries: Record<string, string>): Promise<PackInfo> {
  const root = tempDir(`minecraft-emojis-${name}-`);
  const file = path.join(root, "pack.zip");
  writeZip(file, { "pack.mcmeta": JSON.stringify({ pack: { pack_format: 88 } }), ...entries });
  const zip = await openZip(file);
  return { name, path: file, files: zipPackFiles(zip), source: "zip", base: true, disable: [], version: "test" };
}

describe("minecraft version names", () => {
  test("moving names always refresh the manifest", () => {
    expect(isMovingVersion("latest")).toBe(true);
    expect(isMovingVersion("release")).toBe(true);
    expect(isMovingVersion("snapshot")).toBe(true);
    expect(isMovingVersion("26.3")).toBe(false);
    expect(isMovingVersion("26.4-snapshot-8")).toBe(false);
  });

  test("the warning reports the highest supported version", () => {
    expect(latestGameVersion(["1.15", "1.21", "1.21.4", "1.21.10", "1.21.4-pre1"])).toBe("1.21.10");
    expect(latestGameVersion(["24w14a", "25w01a"])).toBe("25w01a");
    expect(latestGameVersion([])).toBeUndefined();
  });
});

const release = (id: string, releaseTime: string) => ({ id, type: "release", releaseTime });
const snapshot = (id: string, releaseTime: string) => ({ id, type: "snapshot", releaseTime });

describe("snapshot release fallbacks", () => {
  test("prefers the release the snapshot leads to, then the previous release", () => {
    const versions = [
      release("26.4", "2026-12-01T00:00:00+00:00"),
      snapshot("26.4-snapshot-8", "2026-11-10T00:00:00+00:00"),
      release("26.3", "2026-09-01T00:00:00+00:00"),
    ];
    expect(fallbackReleases(versions[1] as (typeof versions)[number], versions)).toEqual(["26.4", "26.3"]);
  });

  test("uses the previous release when the next one does not exist yet", () => {
    const versions = [
      snapshot("26.5-snapshot-1", "2026-12-15T00:00:00+00:00"),
      release("26.4", "2026-12-01T00:00:00+00:00"),
    ];
    expect(fallbackReleases(versions[0] as (typeof versions)[number], versions)).toEqual(["26.4"]);
  });

  test("uses the next release when the snapshot predates every release", () => {
    const versions = [
      release("26.4", "2026-12-01T00:00:00+00:00"),
      snapshot("26.2-snapshot-1", "2026-06-01T00:00:00+00:00"),
      release("26.3", "2026-09-01T00:00:00+00:00"),
    ];
    expect(fallbackReleases(versions[1] as (typeof versions)[number], versions)).toEqual(["26.3"]);
  });

  test("releases have no fallback", () => {
    const versions = [release("26.3", "2026-09-01T00:00:00+00:00")];
    expect(fallbackReleases(versions[0] as (typeof versions)[number], versions)).toEqual([]);
  });
});

describe("disable patterns", () => {
  test("globs and directory prefixes", () => {
    expect(isDisabled("blockstates/white_concrete.json", ["blockstates/*_concrete.json"])).toBe(true);
    expect(isDisabled("blockstates/white_concrete_powder.json", ["blockstates/*_concrete.json"])).toBe(false);
    expect(isDisabled("models/block/observer/front.json", ["models/block/observer"])).toBe(true);
    expect(isDisabled("blockstates/stone.json", ["blockstates/white_concrete.json"])).toBe(false);
  });
});

describe("pack stack", () => {
  test("earlier packs win", () => {
    const first = makePack("first", { "blockstates/x.json": "first" });
    const second = makePack("second", { "blockstates/x.json": "second", "blockstates/y.json": "y" });
    const stack = new PackStack([first, second]);
    expect(stack.read("blockstates/x.json")?.toString()).toBe("first");
    expect(stack.read("blockstates/y.json")?.toString()).toBe("y");
    expect(stack.read("blockstates/missing.json")).toBeNull();
  });

  test("disabled assets fall through to the next pack", () => {
    const first = makePack("first", { "blockstates/x.json": "first" });
    first.disable = ["blockstates/x.json"];
    const second = makePack("second", { "blockstates/x.json": "second" });
    const stack = new PackStack([first, second]);
    expect(stack.read("blockstates/x.json")?.toString()).toBe("second");
  });

  test("list is the union with shadowing", () => {
    const first = makePack("first", { "blockstates/x.json": "first" });
    const second = makePack("second", { "blockstates/x.json": "second", "blockstates/y.json": "y" });
    const stack = new PackStack([first, second]);
    const listed = stack.list("blockstates");
    expect([...listed.keys()].toSorted()).toEqual(["x.json", "y.json"]);
    expect(listed.get("x.json")?.name).toBe("first");
  });

  test("json parses and tolerates invalid files", () => {
    const pack = makePack("json", { "blockstates/valid.json": '{"a":1}' });
    const stack = new PackStack([pack]);
    expect(stack.json("blockstates/valid.json")).toEqual({ a: 1 });
    fs.writeFileSync(path.join(pack.path, "assets/minecraft/blockstates/invalid.json"), "not json");
    expect(stack.json("blockstates/invalid.json")).toBeNull();
  });
});

describe("pack roots and zip archives", () => {
  test("findPackRoot unwraps one top-level directory", () => {
    const root = tempDir("minecraft-emojis-root-");
    const nested = path.join(root, "My Pack");
    fs.mkdirSync(nested, { recursive: true });
    fs.writeFileSync(path.join(nested, "pack.mcmeta"), "{}");
    expect(findPackRoot(root)).toBe(nested);
    expect(findPackRoot(nested)).toBe(nested);
    expect(() => findPackRoot(path.join(root, "missing"))).toThrow(/pack directory not found/);
  });

  test("a zip pack reads, lists and reports its meta", async () => {
    const pack = await zipPack("plain", {
      "assets/minecraft/blockstates/x.json": "zip",
      "assets/minecraft/blockstates/y.json": "y",
      "assets/minecraft/models/block/x.json": "{}",
    });
    const stack = new PackStack([pack]);
    expect(stack.read("blockstates/x.json")?.toString()).toBe("zip");
    expect([...stack.list("blockstates").keys()].toSorted()).toEqual(["x.json", "y.json"]);
    expect(stack.baseAssetNames("blockstates")).toEqual(["x", "y"]);
    expect(pack.files?.meta()?.pack_format).toBe(88);
  });

  test("a zip pack unwraps one top-level directory", async () => {
    const file = path.join(tempDir("minecraft-emojis-wrapped-"), "pack.zip");
    writeZip(file, {
      "Wrapped/pack.mcmeta": JSON.stringify({ pack: { pack_format: 88, description: "wrapped" } }),
      "Wrapped/assets/minecraft/blockstates/x.json": "wrapped",
    });
    const zip = await openZip(file);
    const pack: PackInfo = {
      name: "wrapped",
      path: file,
      files: zipPackFiles(zip),
      source: "zip",
      base: false,
      disable: [],
    };
    expect(new PackStack([pack]).read("blockstates/x.json")?.toString()).toBe("wrapped");
    expect(pack.files?.meta()?.description).toBe("wrapped");
  });
});

function cachedPack(cacheDir: string, project: string, version: string, gameVersions: string[]): void {
  const dir = path.join(cacheDir, "packs", project, version);
  writeZip(path.join(dir, "pack.zip"), {
    "pack.mcmeta": JSON.stringify({ pack: { pack_format: 88 } }),
  });
  fs.writeFileSync(
    path.join(dir, "source.json"),
    JSON.stringify({
      project,
      version,
      version_id: version,
      game_versions: gameVersions,
      url: "https://example.invalid/pack.zip",
      sha1: "",
    }),
  );
}

describe("cached Modrinth packs", () => {
  test("prefer the newest compatible version and the exact game version", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-modrinth-");
    cachedPack(cacheDir, "pack", "2.5.5", ["26.2"]);
    cachedPack(cacheDir, "pack", "2.5.6", ["26.2", "26.3"]);
    cachedPack(cacheDir, "pack", "2.6.0", ["26.3"]);
    const spec = { name: "pack", project: "pack" };
    const cache = new Cache(cacheDir);

    expect((await ensureModrinthPack(spec, "26.2", [], cache)).version).toBe("2.5.6");
    // The exact version beats a newer build that only lists a snapshot fallback.
    expect((await ensureModrinthPack(spec, "26.2", ["26.3"], cache)).version).toBe("2.5.6");
    expect((await ensureModrinthPack(spec, "26.4", ["26.3"], cache)).version).toBe("2.6.0");
    expect((await ensureModrinthPack({ ...spec, version: "2.5.5" }, "26.4", ["26.3"], cache)).version).toBe("2.5.5");
  });

  test("refresh re-resolves and reuses an already cached version", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-refresh-");
    cachedPack(cacheDir, "pack", "2.5.6", ["26.3"]);
    const cache = new Cache(cacheDir);
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(
        JSON.stringify([
          {
            id: "v256",
            version_number: "2.5.6",
            name: "2.5.6",
            game_versions: ["26.3"],
            loaders: ["minecraft"],
            date_published: "2026-01-01T00:00:00Z",
            files: [],
          },
        ]),
      );
    }) as unknown as typeof fetch;

    try {
      const pack = await ensureModrinthPack({ name: "pack", project: "pack" }, "26.3", [], cache, true);
      expect(pack.version).toBe("2.5.6");
      expect(calls).toBe(1);
    } finally {
      globalThis.fetch = original;
    }
  });

  test("reuses a cached pack that does not list the selected version, without the API", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-cached-fallback-");
    cachedPack(cacheDir, "pack", "1.0", ["1.21.4"]);
    const cache = new Cache(cacheDir);
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;

    try {
      const pack = await ensureModrinthPack({ name: "pack", project: "pack" }, "26.3", [], cache);
      expect(pack.version).toBe("1.0");
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("model parents", () => {
  test("a parent cycle throws instead of overflowing the stack", () => {
    const pack = makePack("cycle", {
      "models/block/a.json": JSON.stringify({ parent: "block/b" }),
      "models/block/b.json": JSON.stringify({ parent: "block/a" }),
    });
    expect(() => loadModel(new PackStack([pack]), "block/a", new Map())).toThrow(/parent chain/);
  });
});
