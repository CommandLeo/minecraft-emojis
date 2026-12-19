import { afterAll, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { runRender } from "#commands/render-emojis";
import { runRenderInventory } from "#commands/render-inventory";
import { runRenderSheet } from "#commands/sheet";
import { readJson } from "#core/cache";
import { DEFAULT_RESOURCE_PACKS } from "#core/config";
import { getLogMode, setSilent } from "#core/log";
import { decodePng } from "#core/png";

const cacheDir = path.resolve(".cache");

const cachedManifest = readJson<{ latest: { release: string } }>(path.join(cacheDir, "version_manifest_v2.json"));
const mcVersion = cachedManifest?.latest.release ?? "latest";

const vanillaReady = fs.existsSync(path.join(cacheDir, "jars", mcVersion, "client.jar"));
const packsReady = DEFAULT_RESOURCE_PACKS.filter(spec => spec.source.kind === "modrinth").every(spec => {
  if (spec.source.kind !== "modrinth") return false;
  const project = path.join(cacheDir, "packs", spec.source.project);
  if (!fs.existsSync(project)) return false;
  return fs.readdirSync(project).some(version => fs.existsSync(path.join(project, version, "pack.zip")));
});
const testIf = vanillaReady && packsReady ? test : test.skip;

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "minecraft-emojis-commands-"));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

/** Options shared by both render commands; renders at 32 px. */
function base() {
  return {
    version: mcVersion,
    cacheDir,
    cache: true,
    skipPack: [],
    disable: [],
    size: "32",
    silent: true,
  };
}

/** A manifest left by an earlier full run; narrowed runs must not replace it. */
const sentinel = { marker: "full-run" };

describe("render command output", () => {
  testIf("a named emoji render leaves the full manifest alone", async () => {
    const out = tempDir();
    fs.mkdirSync(path.join(out, "emojis"), { recursive: true });
    fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(sentinel));

    const result = await runRender(["oak_log"], { ...base(), out });

    expect(fs.existsSync(path.join(out, "emojis", "oak_log.png"))).toBe(true);
    expect(readJson(path.join(out, "manifest.json"))).toEqual(sentinel);
    expect(result.rendered[0]?.png).toBeUndefined();
  });

  testIf("--clean replaces the emoji set and its manifest", async () => {
    const out = tempDir();
    fs.mkdirSync(path.join(out, "emojis"), { recursive: true });
    fs.writeFileSync(path.join(out, "emojis", "stale.png"), "old");
    fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(sentinel));

    await runRender(["oak_log"], { ...base(), out, clean: true });

    expect(fs.existsSync(path.join(out, "emojis", "stale.png"))).toBe(false);
    const manifest = readJson<{ emojis: Array<{ name: string }> }>(path.join(out, "manifest.json"));
    expect(manifest?.emojis.map(emoji => emoji.name)).toEqual(["oak_log"]);
  });

  testIf("a narrowed primary render leaves existing files and manifest alone", async () => {
    const out = tempDir();
    fs.mkdirSync(path.join(out, "emojis"), { recursive: true });
    fs.writeFileSync(path.join(out, "emojis", "stale.png"), "old");
    fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(sentinel));

    await runRender([], { ...base(), out, primary: true, only: "oak_log" });

    expect(fs.existsSync(path.join(out, "emojis", "stale.png"))).toBe(true);
    expect(fs.existsSync(path.join(out, "emojis", "oak_log.png"))).toBe(true);
    expect(readJson(path.join(out, "manifest.json"))).toEqual(sentinel);
  });

  testIf("library renders restore the previous log mode on success and errors", async () => {
    setSilent(false);
    try {
      await runRender(["oak_log"], base());
      expect(getLogMode()).toBe("text");

      const out = tempDir();
      await runRenderInventory(["apple"], { ...base(), out, shading: true });
      expect(getLogMode()).toBe("text");

      await runRenderSheet("emojis", { ...base(), out, cell: "16", only: "oak_log" });
      expect(getLogMode()).toBe("text");

      const notADir = path.join(out, "not-a-dir");
      fs.writeFileSync(notADir, "x");
      await expect(runRender(["oak_log"], { ...base(), out: notADir })).rejects.toThrow();
      expect(getLogMode()).toBe("text");
    } finally {
      setSilent(true);
    }
  });

  testIf("omitting out renders in memory without writing output files", async () => {
    const cwd = tempDir();
    const previous = process.cwd();
    process.chdir(cwd);
    try {
      const result = await runRender(["oak_log"], base());

      expect(fs.readdirSync(cwd)).toEqual([]);
      expect(result.rendered).toHaveLength(1);
      expect(result.rendered[0]?.name).toBe("oak_log");
      expect(result.rendered[0]?.png).toBeInstanceOf(Buffer);
      expect(result.manifest.emojis[0]?.name).toBe("oak_log");
      expect("png" in (result.manifest.emojis[0] ?? {})).toBe(false);
    } finally {
      process.chdir(previous);
    }
  });

  testIf("a named inventory render leaves the full manifest alone", async () => {
    const out = tempDir();
    fs.mkdirSync(path.join(out, "inventory"), { recursive: true });
    fs.writeFileSync(path.join(out, "inventory", "manifest.json"), JSON.stringify(sentinel));

    await runRenderInventory(["apple"], { ...base(), out, shading: true });

    expect(fs.existsSync(path.join(out, "inventory", "apple.png"))).toBe(true);
    expect(readJson(path.join(out, "inventory", "manifest.json"))).toEqual(sentinel);
  });

  testIf("--clean with an unknown emoji leaves the existing set alone", async () => {
    const out = tempDir();
    fs.mkdirSync(path.join(out, "emojis"), { recursive: true });
    fs.writeFileSync(path.join(out, "emojis", "oak_log.png"), "old");
    fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(sentinel));

    const result = await runRender(["oak_lgo"], { ...base(), out, clean: true });

    expect(result.missing).toEqual(["oak_lgo"]);
    expect(fs.existsSync(path.join(out, "emojis", "oak_log.png"))).toBe(true);
    expect(readJson(path.join(out, "manifest.json"))).toEqual(sentinel);
  });

  testIf("--clean with an item that has no icon leaves the existing set alone", async () => {
    const out = tempDir();
    fs.mkdirSync(path.join(out, "inventory"), { recursive: true });
    fs.writeFileSync(path.join(out, "inventory", "apple.png"), "old");
    fs.writeFileSync(path.join(out, "inventory", "manifest.json"), JSON.stringify(sentinel));

    await runRenderInventory(["air"], { ...base(), out, shading: true, clean: true });

    expect(fs.existsSync(path.join(out, "inventory", "apple.png"))).toBe(true);
    expect(readJson(path.join(out, "inventory", "manifest.json"))).toEqual(sentinel);
  });

  testIf("runRenderInventory does not change the process exit code", async () => {
    const out = tempDir();
    const previous = process.exitCode;
    process.exitCode = undefined;
    try {
      await runRenderInventory(["apple"], { ...base(), out, shading: true });
      expect(process.exitCode).toBeUndefined();
    } finally {
      process.exitCode = previous;
    }
  });

  testIf("a custom local-pack item is rendered and not reported missing", async () => {
    const out = tempDir();
    const pack = tempDir();
    const write = (relative: string, data: string) => {
      const file = path.join(pack, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
    };
    write("pack.mcmeta", JSON.stringify({ pack: { pack_format: 88 } }));
    write(
      "assets/minecraft/items/custom_item.json",
      JSON.stringify({ model: { type: "minecraft:model", model: "minecraft:item/custom_item" } }),
    );
    write(
      "assets/minecraft/models/item/custom_item.json",
      JSON.stringify({ parent: "item/generated", textures: { layer0: "minecraft:item/apple" } }),
    );

    const result = await runRenderInventory(["custom_item"], {
      ...base(),
      out,
      shading: true,
      pack: [`custom=dir:${pack}`],
    });

    expect(result.missing).toEqual([]);
    expect(fs.existsSync(path.join(out, "inventory", "custom_item.png"))).toBe(true);
  });

  testIf("an explicitly requested emoji that renders empty is an error", async () => {
    const out = tempDir();
    const result = await runRender(["redstone_dust_off"], {
      ...base(),
      out,
      disable: ["redstone-dust:textures/block/inline_redstone_dust.png"],
    });

    expect(result.errors).toHaveLength(1);
    expect(result.rendered).toEqual([]);
  });

  testIf("render-sheet rejects a sheet over the pixel cap", async () => {
    const out = tempDir();
    await expect(runRenderSheet("emojis", { ...base(), out, cell: "1024", only: "oak*" })).rejects.toThrow(
      /sheet too large/,
    );
  });

  testIf("render-sheet writes the grid and its index", async () => {
    const out = tempDir();

    await runRenderSheet("emojis", {
      ...base(),
      out,
      cell: "16",
      only: "oak_log,oak_planks",
    });

    const index = readJson<{ cell: number; cols: number; rows: number; cells: Array<{ name: string }> }>(
      path.join(out, "sheet.json"),
    );
    expect(index?.cells.map(cell => cell.name)).toEqual(["oak_log", "oak_planks"]);
    expect([index?.cols, index?.rows]).toEqual([2, 1]);
    const png = decodePng(fs.readFileSync(path.join(out, "sheet.png")));
    expect([png.width, png.height]).toEqual([32, 16]);
  });
});
