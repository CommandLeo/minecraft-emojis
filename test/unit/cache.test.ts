import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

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

  test("a temporary cache is a fresh existing directory and disposes cleanly", () => {
    const listeners = process.listenerCount("SIGINT");
    const first = temporaryCache();
    const second = temporaryCache();
    expect(first.temporary).toBe(true);
    expect(fs.statSync(first.dir).isDirectory()).toBe(true);
    expect(first.dir).not.toBe(second.dir);
    expect(process.listenerCount("SIGINT")).toBe(listeners + 1);
    const firstDir = first.dir;
    first.dispose();
    expect(fs.existsSync(firstDir)).toBe(false);
    expect(process.listenerCount("SIGINT")).toBe(listeners + 1);
    second.dispose();
    expect(process.listenerCount("SIGINT")).toBe(listeners);
  });

  test("signal cleanup lets host listeners run and keeps the active cache", () => {
    if (process.platform === "win32") return;
    const moduleUrl = JSON.stringify(pathToFileURL(path.resolve("src/core/cache.ts")).href);
    const script = `
      import { temporaryCache } from ${moduleUrl};
      import fs from "node:fs";
      const cache = temporaryCache();
      let hostRan = false;
      process.on("SIGINT", () => { hostRan = true; });
      process.kill(process.pid, "SIGINT");
      setTimeout(() => {
        const existsAfterSignal = fs.existsSync(cache.dir);
        cache.dispose();
        console.log(JSON.stringify({ hostRan, existsAfterSignal, existsAfterDispose: fs.existsSync(cache.dir) }));
      }, 50);
    `;
    const child = spawnSync(process.execPath, ["-e", script], { encoding: "utf8" });
    expect(child.status).toBe(0);
    const result = JSON.parse(child.stdout.trim()) as {
      hostRan: boolean;
      existsAfterSignal: boolean;
      existsAfterDispose: boolean;
    };
    expect(result.hostRan).toBe(true);
    expect(result.existsAfterSignal).toBe(true);
    expect(result.existsAfterDispose).toBe(false);
  });

  test("signal cleanup respects a host once listener registered before the cache", () => {
    if (process.platform === "win32") return;
    const moduleUrl = JSON.stringify(pathToFileURL(path.resolve("src/core/cache.ts")).href);
    const script = `
      import { temporaryCache } from ${moduleUrl};
      import fs from "node:fs";
      let hostRan = false;
      process.once("SIGINT", () => { hostRan = true; });
      const cache = temporaryCache();
      process.kill(process.pid, "SIGINT");
      setTimeout(() => {
        const exists = fs.existsSync(cache.dir);
        cache.dispose();
        console.log(JSON.stringify({ hostRan, exists }));
      }, 50);
    `;
    const child = spawnSync(process.execPath, ["-e", script], { encoding: "utf8" });
    expect(child.status).toBe(0);
    const result = JSON.parse(child.stdout.trim()) as { hostRan: boolean; exists: boolean };
    expect(result.hostRan).toBe(true);
    expect(result.exists).toBe(true);
  });

  test("signal cleanup exits 130 when there is no host listener", () => {
    if (process.platform === "win32") return;
    const moduleUrl = JSON.stringify(pathToFileURL(path.resolve("src/core/cache.ts")).href);
    const script = `
      import { temporaryCache } from ${moduleUrl};
      const cache = temporaryCache();
      process.stdout.write(cache.dir + String.fromCharCode(10));
      process.kill(process.pid, "SIGINT");
    `;
    const child = spawnSync(process.execPath, ["-e", script], { encoding: "utf8" });
    expect(child.status).toBe(130);
    const dir = child.stdout.trim();
    expect(dir.length).toBeGreaterThan(0);
    expect(fs.existsSync(dir)).toBe(false);
  });
});
