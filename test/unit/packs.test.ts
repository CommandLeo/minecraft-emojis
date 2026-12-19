import { afterAll, describe, expect, test } from "bun:test";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Cache } from "#core/cache";
import { setSilent } from "#core/log";
import { openZip } from "#core/zip";
import { ensurePacks } from "#packs/ensure";
import { loadModel } from "#packs/model";
import { ensureModrinthPack } from "#packs/modrinth";
import {
  PackStack,
  dirPackFiles,
  findPackRoot,
  isDisabled,
  isEnabled,
  zipPackFiles,
  type PackInfo,
} from "#packs/package";
import { ensureVanilla, fallbackReleases, isMovingVersion, latestGameVersion } from "#packs/vanilla";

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

describe("enable patterns", () => {
  test("globs and directory prefixes, with unset allowing everything", () => {
    expect(isEnabled("blockstates/white_concrete.json", undefined)).toBe(true);
    expect(isEnabled("blockstates/white_concrete.json", [])).toBe(false);
    expect(isEnabled("blockstates/white_concrete.json", ["blockstates/*_concrete.json"])).toBe(true);
    expect(isEnabled("models/block/observer/front.json", ["models/block/observer"])).toBe(true);
    expect(isEnabled("blockstates/stone.json", ["blockstates/white_concrete.json"])).toBe(false);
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

  test("directory pack reads stay inside the pack root", () => {
    const pack = makePack("traversal", {});
    const secret = path.join(pack.path, "assets", "secret.json");
    fs.mkdirSync(path.dirname(secret), { recursive: true });
    fs.writeFileSync(secret, '{"secret":true}');
    const files = dirPackFiles(pack.path);
    expect(files.read("../secret.json")).toBeNull();
    expect(files.read("blockstates/../../secret.json")).toBeNull();
    expect(files.list("../")).toEqual([]);
  });

  test("directory pack reads reject symlinks that point outside the pack", () => {
    if (process.platform === "win32") return;
    const pack = makePack("symlink", {});
    const outside = path.join(tempDir("minecraft-emojis-outside-"), "secret.json");
    fs.writeFileSync(outside, '{"secret":true}');
    const link = path.join(pack.path, "assets", "minecraft", "blockstates", "escape.json");
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(outside, link);
    const files = dirPackFiles(pack.path);
    expect(files.read("blockstates/escape.json")).toBeNull();
  });

  test("directory pack lists symlinked files that stay inside the pack", () => {
    if (process.platform === "win32") return;
    const pack = makePack("symlink-list", { "blockstates/target.json": "{}" });
    const assets = path.join(pack.path, "assets", "minecraft");
    const outside = path.join(tempDir("minecraft-emojis-outside-list-"), "secret.json");
    fs.writeFileSync(outside, "{}");
    fs.symlinkSync("target.json", path.join(assets, "blockstates", "link.json"));
    fs.symlinkSync(outside, path.join(assets, "blockstates", "escape.json"));
    const files = dirPackFiles(pack.path);
    expect(files.list("blockstates").toSorted()).toEqual(["link.json", "target.json"]);
    expect(files.read("blockstates/link.json")?.toString()).toBe("{}");
  });

  test("disabled assets fall through to the next pack", () => {
    const first = makePack("first", { "blockstates/x.json": "first" });
    first.disable = ["blockstates/x.json"];
    const second = makePack("second", { "blockstates/x.json": "second" });
    const stack = new PackStack([first, second]);
    expect(stack.read("blockstates/x.json")?.toString()).toBe("second");
  });

  test("allowlisted assets fall through unless allowed and not disabled", () => {
    const first = makePack("first", {
      "blockstates/a.json": "first-a",
      "blockstates/b.json": "first-b",
      "blockstates/c.json": "first-c",
    });
    first.enable = ["blockstates/a.json", "blockstates/b.json"];
    first.disable = ["blockstates/b.json"];
    const second = makePack("second", { "blockstates/c.json": "second-c" });
    const stack = new PackStack([first, second]);
    expect(stack.read("blockstates/a.json")?.toString()).toBe("first-a");
    expect(stack.read("blockstates/b.json")).toBeNull();
    expect(stack.read("blockstates/c.json")?.toString()).toBe("second-c");
    expect([...stack.list("blockstates").keys()].toSorted()).toEqual(["a.json", "c.json"]);
  });

  test("an empty allowlist excludes the entire pack", () => {
    const first = makePack("empty", { "blockstates/x.json": "first" });
    first.enable = [];
    const second = makePack("second", { "blockstates/x.json": "second" });
    const stack = new PackStack([first, second]);
    expect(stack.read("blockstates/x.json")?.toString()).toBe("second");
    expect(stack.list("blockstates").get("x.json")?.name).toBe("second");
  });

  test("list is the union with shadowing", () => {
    const first = makePack("first", { "blockstates/x.json": "first" });
    const second = makePack("second", { "blockstates/x.json": "second", "blockstates/y.json": "y" });
    const stack = new PackStack([first, second]);
    const listed = stack.list("blockstates");
    expect([...listed.keys()].toSorted()).toEqual(["x.json", "y.json"]);
    expect(listed.get("x.json")?.name).toBe("first");
  });

  test("base asset names honor allowlist and disable", () => {
    const base = makePack("base", {
      "blockstates/a.json": "a",
      "blockstates/b.json": "b",
      "blockstates/c.json": "c",
    });
    base.base = true;
    base.enable = ["blockstates/a.json", "blockstates/b.json"];
    base.disable = ["blockstates/b.json"];
    const stack = new PackStack([base, makePack("next", {})]);
    expect(stack.baseAssetNames("blockstates")).toEqual(["a"]);
    base.enable = [];
    expect(stack.baseAssetNames("blockstates")).toEqual([]);
  });

  test("json parses and tolerates invalid files", () => {
    const pack = makePack("json", { "blockstates/valid.json": '{"a":1}' });
    const stack = new PackStack([pack]);
    expect(stack.json("blockstates/valid.json")).toEqual({ a: 1 });
    fs.writeFileSync(path.join(pack.path, "assets/minecraft/blockstates/invalid.json"), "not json");
    expect(stack.json("blockstates/invalid.json")).toBeNull();
  });

  test("json caches parsed documents for the stack lifetime", () => {
    const pack = makePack("json-cache", { "blockstates/x.json": '{"a":1}' });
    const stack = new PackStack([pack]);
    expect(stack.json("blockstates/x.json")).toEqual({ a: 1 });
    fs.writeFileSync(path.join(pack.path, "assets/minecraft/blockstates/x.json"), '{"a":2}');
    expect(stack.json("blockstates/x.json")).toEqual({ a: 1 });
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

function cachedPack(
  cacheDir: string,
  project: string,
  version: string,
  gameVersions: string[],
  versionId = version,
): void {
  const dir = path.join(cacheDir, "packs", project, version);
  writeZip(path.join(dir, "pack.zip"), {
    "pack.mcmeta": JSON.stringify({ pack: { pack_format: 88 } }),
  });
  fs.writeFileSync(
    path.join(dir, "source.json"),
    JSON.stringify({
      project,
      version,
      version_id: versionId,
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

  test("rejects unsafe project names before touching the cache", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-modrinth-invalid-");
    const cache = new Cache(cacheDir);
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("unexpected network request");
    }) as unknown as typeof fetch;
    try {
      await expect(ensureModrinthPack({ name: "bad", project: "../../escaped" }, "26.4", [], cache)).rejects.toThrow(
        /invalid Modrinth project/,
      );
    } finally {
      globalThis.fetch = original;
    }
  });

  test("rejects unsafe version numbers before creating cache paths", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-modrinth-version-");
    const cache = new Cache(cacheDir);
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify([
          {
            id: "v1",
            version_number: "../../escaped",
            name: "bad",
            game_versions: ["26.4"],
            loaders: ["minecraft"],
            date_published: "2026-01-01T00:00:00Z",
            files: [],
          },
        ]),
      )) as unknown as typeof fetch;
    try {
      await expect(ensureModrinthPack({ name: "bad", project: "pack" }, "26.4", [], cache)).rejects.toThrow(
        /invalid Modrinth version/,
      );
      expect(fs.existsSync(path.join(cacheDir, "escaped"))).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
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

  test("finds a cached pack pinned by version id without the API", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-modrinth-id-");
    cachedPack(cacheDir, "pack", "2.5.6", ["26.4"], "v256");
    const cache = new Cache(cacheDir);
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;

    try {
      const pack = await ensureModrinthPack({ name: "pack", project: "pack", version: "v256" }, "26.4", [], cache);
      expect(pack.version).toBe("2.5.6");
    } finally {
      globalThis.fetch = original;
    }
  });

  test("ignores a cached pack whose zip does not match its stored sha1", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-modrinth-corrupt-");
    cachedPack(cacheDir, "pack", "2.5.6", ["26.4"]);
    const source = path.join(cacheDir, "packs", "pack", "2.5.6", "source.json");
    fs.writeFileSync(
      source,
      JSON.stringify({
        project: "pack",
        version: "2.5.6",
        version_id: "2.5.6",
        game_versions: ["26.4"],
        url: "https://example.invalid/pack.zip",
        sha1: "0".repeat(40),
      }),
    );
    const cache = new Cache(cacheDir);
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;

    try {
      await expect(ensureModrinthPack({ name: "pack", project: "pack" }, "26.4", [], cache)).rejects.toThrow(/offline/);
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

describe("corrupt vanilla cache", () => {
  test("a cached jar that cannot be opened is downloaded again", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-vanilla-");
    const id = "26.4";
    const zipFile = path.join(tempDir("minecraft-emojis-vanilla-zip-"), "client.jar");
    writeZip(zipFile, { "pack.mcmeta": JSON.stringify({ pack: { pack_format: 88 } }) });
    const zipBody = fs.readFileSync(zipFile);
    const sha1 = crypto.createHash("sha1").update(zipBody).digest("hex");
    let downloads = 0;
    let origin = "";
    let server: ReturnType<typeof Bun.serve>;
    server = Bun.serve({
      port: 0,
      fetch(request): Response {
        const pathname = new URL(request.url).pathname;
        if (pathname === "/version.json") {
          return Response.json({
            id,
            downloads: { client: { url: `${origin}/client.jar`, sha1, size: zipBody.length } },
          });
        }
        if (pathname === "/client.jar") {
          downloads++;
          return new Response(zipBody);
        }
        return new Response("missing", { status: 404 });
      },
    });
    origin = `http://127.0.0.1:${server.port}`;
    try {
      const cache = new Cache(cacheDir);
      fs.writeFileSync(
        path.join(cacheDir, "version_manifest_v2.json"),
        JSON.stringify({
          latest: { release: id, snapshot: id },
          versions: [
            {
              id,
              type: "release",
              url: `${origin}/version.json`,
              sha1: "",
              time: "2026-01-01T00:00:00Z",
              releaseTime: "2026-01-01T00:00:00Z",
            },
          ],
        }),
      );
      const jar = cache.file("jars", id, "client.jar");
      fs.mkdirSync(path.dirname(jar), { recursive: true });
      fs.writeFileSync(jar, "not a zip");

      const pack = await ensureVanilla(id, cache);
      expect(pack.version).toBe(id);
      expect(downloads).toBe(1);
      expect(fs.readFileSync(jar).equals(zipBody)).toBe(true);
      pack.files?.close?.();
    } finally {
      server.stop(true);
    }
  });

  test("a cached jar that fails its recorded hash check is downloaded again", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-vanilla-hash-");
    const id = "26.4";
    const zipFile = path.join(tempDir("minecraft-emojis-vanilla-hash-zip-"), "client.jar");
    writeZip(zipFile, { "pack.mcmeta": JSON.stringify({ pack: { pack_format: 88 } }) });
    const zipBody = fs.readFileSync(zipFile);
    const sha1 = crypto.createHash("sha1").update(zipBody).digest("hex");
    let downloads = 0;
    let origin = "";
    let server: ReturnType<typeof Bun.serve>;
    server = Bun.serve({
      port: 0,
      fetch(request): Response {
        const pathname = new URL(request.url).pathname;
        if (pathname === "/version.json") {
          return Response.json({
            id,
            downloads: { client: { url: `${origin}/client.jar`, sha1, size: zipBody.length } },
          });
        }
        if (pathname === "/client.jar") {
          downloads++;
          return new Response(zipBody);
        }
        return new Response("missing", { status: 404 });
      },
    });
    origin = `http://127.0.0.1:${server.port}`;
    try {
      const cache = new Cache(cacheDir);
      fs.writeFileSync(
        path.join(cacheDir, "version_manifest_v2.json"),
        JSON.stringify({
          latest: { release: id, snapshot: id },
          versions: [
            {
              id,
              type: "release",
              url: `${origin}/version.json`,
              sha1: "",
              time: "2026-01-01T00:00:00Z",
              releaseTime: "2026-01-01T00:00:00Z",
            },
          ],
        }),
      );
      const jar = cache.file("jars", id, "client.jar");
      fs.mkdirSync(path.dirname(jar), { recursive: true });
      fs.writeFileSync(jar, zipBody);
      fs.writeFileSync(`${jar}.sha1`, `${"0".repeat(40)}\n`);

      const pack = await ensureVanilla(id, cache);
      expect(pack.version).toBe(id);
      expect(downloads).toBe(1);
      expect(fs.readFileSync(jar).equals(zipBody)).toBe(true);
      expect(fs.readFileSync(`${jar}.sha1`, "utf8").trim()).toBe(sha1);
      pack.files?.close?.();
    } finally {
      server.stop(true);
    }
  });

  test("a failed retry removes the broken jar", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-vanilla-retry-");
    const id = "26.4";
    const invalid = Buffer.from("still not a zip");
    const sha1 = crypto.createHash("sha1").update(invalid).digest("hex");
    let origin = "";
    let server: ReturnType<typeof Bun.serve>;
    server = Bun.serve({
      port: 0,
      fetch(request): Response {
        const pathname = new URL(request.url).pathname;
        if (pathname === "/version.json") {
          return Response.json({
            id,
            downloads: { client: { url: `${origin}/client.jar`, sha1, size: invalid.length } },
          });
        }
        if (pathname === "/client.jar") return new Response(invalid);
        return new Response("missing", { status: 404 });
      },
    });
    origin = `http://127.0.0.1:${server.port}`;
    try {
      const cache = new Cache(cacheDir);
      fs.writeFileSync(
        path.join(cacheDir, "version_manifest_v2.json"),
        JSON.stringify({
          latest: { release: id, snapshot: id },
          versions: [
            {
              id,
              type: "release",
              url: `${origin}/version.json`,
              sha1: "",
              time: "2026-01-01T00:00:00Z",
              releaseTime: "2026-01-01T00:00:00Z",
            },
          ],
        }),
      );
      const jar = cache.file("jars", id, "client.jar");
      fs.mkdirSync(path.dirname(jar), { recursive: true });
      fs.writeFileSync(jar, "not a zip");

      await expect(ensureVanilla(id, cache)).rejects.toThrow();
      expect(fs.existsSync(jar)).toBe(false);
    } finally {
      server.stop(true);
    }
  });

  test("a fresh downloaded bad jar is not downloaded again", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-vanilla-fresh-");
    const id = "26.4";
    const invalid = Buffer.from("bad fresh zip");
    const sha1 = crypto.createHash("sha1").update(invalid).digest("hex");
    let downloads = 0;
    let origin = "";
    let server: ReturnType<typeof Bun.serve>;
    server = Bun.serve({
      port: 0,
      fetch(request): Response {
        const pathname = new URL(request.url).pathname;
        if (pathname === "/version.json") {
          return Response.json({
            id,
            downloads: { client: { url: `${origin}/client.jar`, sha1, size: invalid.length } },
          });
        }
        if (pathname === "/client.jar") {
          downloads++;
          return new Response(invalid);
        }
        return new Response("missing", { status: 404 });
      },
    });
    origin = `http://127.0.0.1:${server.port}`;
    try {
      const cache = new Cache(cacheDir);
      fs.writeFileSync(
        path.join(cacheDir, "version_manifest_v2.json"),
        JSON.stringify({
          latest: { release: id, snapshot: id },
          versions: [
            {
              id,
              type: "release",
              url: `${origin}/version.json`,
              sha1: "",
              time: "2026-01-01T00:00:00Z",
              releaseTime: "2026-01-01T00:00:00Z",
            },
          ],
        }),
      );
      const jar = cache.file("jars", id, "client.jar");

      await expect(ensureVanilla(id, cache)).rejects.toThrow();
      expect(downloads).toBe(1);
      expect(fs.existsSync(jar)).toBe(false);
    } finally {
      server.stop(true);
    }
  });
});

describe("configured packs", () => {
  test("packs replaces the defaults and always appends vanilla", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-ensure-");
    const id = "26.4";
    fs.writeFileSync(
      path.join(cacheDir, "version_manifest_v2.json"),
      JSON.stringify({
        latest: { release: id, snapshot: id },
        versions: [
          {
            id,
            type: "release",
            url: "https://example.invalid/version.json",
            sha1: "",
            time: "2026-01-01T00:00:00Z",
            releaseTime: "2026-01-01T00:00:00Z",
          },
        ],
      }),
    );
    writeZip(path.join(cacheDir, "jars", id, "client.jar"), {
      "pack.mcmeta": JSON.stringify({ pack: { pack_format: 88 } }),
    });
    const local = makePack("custom", { "blockstates/custom.json": '{"variants":{}}' });
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("unexpected network request");
    }) as unknown as typeof fetch;
    try {
      const setup = await ensurePacks({
        mcVersion: id,
        cacheDir,
        packs: [{ name: "custom", source: { kind: "dir", path: local.path } }],
      });
      try {
        expect(setup.packs.map(pack => pack.name)).toEqual(["custom", "vanilla"]);
        expect(setup.stack.read("blockstates/custom.json")?.toString()).toBe('{"variants":{}}');
      } finally {
        setup.dispose();
      }

      const customBase = await ensurePacks({
        mcVersion: id,
        cacheDir,
        packs: [{ name: "base", source: { kind: "dir", path: local.path }, base: true }],
      });
      try {
        expect(customBase.packs.map(pack => [pack.name, pack.base])).toEqual([
          ["base", true],
          ["vanilla", false],
        ]);
        expect(customBase.stack.basePack().name).toBe("base");
      } finally {
        customBase.dispose();
      }
    } finally {
      globalThis.fetch = original;
    }
  });

  test("rejects duplicate pack names, including vanilla", async () => {
    setSilent(true);
    const cacheDir = tempDir("minecraft-emojis-ensure-duplicate-");
    await expect(
      ensurePacks({ cacheDir, packs: [{ name: "vanilla", source: { kind: "dir", path: "unused" } }] }),
    ).rejects.toThrow("duplicate pack name 'vanilla'");
    await expect(
      ensurePacks({
        cacheDir,
        packs: [
          { name: "same", source: { kind: "dir", path: "unused" } },
          { name: "same", source: { kind: "dir", path: "unused" } },
        ],
      }),
    ).rejects.toThrow("duplicate pack name 'same'");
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
