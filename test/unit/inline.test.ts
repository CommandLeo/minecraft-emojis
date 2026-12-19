import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { InlinePackSource } from "#core/config";
import { setSilent } from "#core/log";
import { ensurePacks } from "#packs/ensure";
import { inlinePackFiles } from "#packs/inline";

import { writeZip } from "../helpers/zip.ts";

describe("inline packs", () => {
  test("serves files, listings and metadata directly from the source", () => {
    const source: InlinePackSource = {
      kind: "inline",
      files: {
        "blockstates/a.json": '{"variants":{}}',
        "models/block/a.json": "{}",
        "models/block/nested/b.json": new Uint8Array([1, 2, 3]),
      },
      meta: { description: "example pack", pack_format: 88 },
    };
    const files = inlinePackFiles(source);
    expect(files.read("blockstates/a.json")?.toString()).toBe('{"variants":{}}');
    expect(files.read("missing.json")).toBeNull();
    expect(files.list("blockstates")).toEqual(["a.json"]);
    expect(files.list("models/block")).toEqual(["a.json"]);
    expect([...(files.read("models/block/nested/b.json") ?? [])]).toEqual([1, 2, 3]);
    expect(files.meta()).toEqual({ description: "example pack", pack_format: 88 });
  });

  test("a named inline pack resolves and honors disable by pack name", async () => {
    setSilent(true);
    const id = "26.4";
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "minecraft-emojis-inline-"));
    const cacheDir = path.join(root, "cache");
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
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

      const source: InlinePackSource = {
        kind: "inline",
        files: {
          "blockstates/a.json": '{"variants":{}}',
          "models/block/a.json": "{}",
        },
      };
      const setup = await ensurePacks({
        mcVersion: id,
        cacheDir,
        packs: [{ name: "my-inline", source }],
        disable: [{ pack: "my-inline", path: "blockstates/a.json" }],
      });
      try {
        expect(setup.packs.map(pack => pack.name)).toEqual(["my-inline", "vanilla"]);
        expect(setup.packs[0]).toMatchObject({
          name: "my-inline",
          source: "inline",
          path: "inline:my-inline",
          disable: ["blockstates/a.json"],
        });
        expect(setup.stack.read("blockstates/a.json")).toBeNull();
        expect(setup.stack.read("models/block/a.json")?.toString()).toBe("{}");
      } finally {
        setup.dispose();
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
