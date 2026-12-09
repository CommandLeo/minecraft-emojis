import { afterAll, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Cache, temporaryCache, userCacheDir } from "#core/cache";

const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

describe("cache location", () => {
  test("uses the OS cache directory and honours XDG_CACHE_HOME on Linux", () => {
    if (process.platform !== "linux") return;
    const previous = process.env.XDG_CACHE_HOME;
    const xdg = tempDir("minecraft-emojis-xdg-");
    process.env.XDG_CACHE_HOME = xdg;
    try {
      expect(userCacheDir()).toBe(path.join(xdg, "minecraft-data"));
    } finally {
      if (previous === undefined) delete process.env.XDG_CACHE_HOME;
      else process.env.XDG_CACHE_HOME = previous;
    }
  });

  test("defaults to an explicit directory that is not temporary", () => {
    const dir = tempDir("minecraft-emojis-cache-");
    const cache = new Cache(dir);
    expect(cache.dir).toBe(path.resolve(dir));
    expect(cache.temporary).toBe(false);
    expect(cache.file("packs", "a")).toBe(path.join(path.resolve(dir), "packs", "a"));
  });

  test("a temporary cache is a fresh existing directory", () => {
    const first = temporaryCache();
    const second = temporaryCache();
    expect(first.temporary).toBe(true);
    expect(fs.statSync(first.dir).isDirectory()).toBe(true);
    expect(first.dir).not.toBe(second.dir);
  });
});
