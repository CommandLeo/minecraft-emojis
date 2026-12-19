import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { writeZip } from "../helpers/zip.ts";

function runCli(...args: string[]) {
  return spawnSync(process.execPath, [path.resolve("src/cli.ts"), ...args], { encoding: "utf8" });
}

const failingCases = [
  ["render-emojis", "--size", "0"],
  ["render-inventory", "--size", "0"],
  ["render-sheet", "emojis", "--cell", "0"],
  ["inspect-block", "stone", "--size", "0"],
  ["inspect-item", "stone", "--size", "0"],
];

function tempRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "minecraft-emojis-cli-packs-"));
}

function seedCache(root: string, id: string): string {
  const cacheDir = path.join(root, "cache");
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
  return cacheDir;
}

function cacheModrinthPack(cacheDir: string, project: string, version: string, id: string): void {
  const dir = path.join(cacheDir, "packs", project, version);
  writeZip(path.join(dir, "pack.zip"), {
    "pack.mcmeta": JSON.stringify({ pack: { pack_format: 88 } }),
  });
  fs.writeFileSync(
    path.join(dir, "source.json"),
    JSON.stringify({
      project,
      version,
      version_id: `v-${version}`,
      game_versions: [id],
      url: "https://example.invalid/pack.zip",
      sha1: "",
    }),
  );
}

function localPack(root: string): string {
  const dir = path.join(root, "pack");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "pack.mcmeta"), JSON.stringify({ pack: { pack_format: 88 } }));
  return dir;
}

describe("CLI error logging", () => {
  for (const args of failingCases) {
    test(`${args[0]} --json prints a JSON error event`, () => {
      const child = runCli(...args, "--json");
      expect(child.status).toBe(1);
      const line = child.stderr.trim().split("\n").at(-1) ?? "";
      expect(JSON.parse(line)).toMatchObject({ level: "error", event: "run.error" });
    });

    test(`${args[0]} --silent suppresses errors`, () => {
      const child = runCli(...args, "--silent");
      expect(child.status).toBe(1);
      expect(child.stdout).toBe("");
      expect(child.stderr).toBe("");
    });
  }
});

describe("--pack", () => {
  test("local packs stay with --no-default-packs and support enable", () => {
    const id = "26.4";
    const root = tempRoot();
    try {
      const cacheDir = seedCache(root, id);
      const local = localPack(root);
      const child = runCli(
        "list-packs",
        "--json",
        "--no-default-packs",
        "--cache-dir",
        cacheDir,
        "--minecraft-version",
        id,
        "--pack",
        `custom=dir:${local}`,
        "--enable",
        "custom:blockstates/example.json",
      );
      expect(child.status).toBe(0);
      const payload = JSON.parse(child.stdout) as {
        packs: Array<{ name: string; source: string; enable?: string[] }>;
      };
      expect(payload.packs.map(pack => [pack.name, pack.source])).toEqual([
        ["custom", "dir"],
        ["vanilla", "vanilla"],
      ]);
      expect(payload.packs[0]?.enable).toEqual(["blockstates/example.json"]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("adds a custom Modrinth pack pinned by version", () => {
    const id = "26.4";
    const root = tempRoot();
    try {
      const cacheDir = seedCache(root, id);
      cacheModrinthPack(cacheDir, "custom-project", "1.2.3", id);
      const child = runCli(
        "list-packs",
        "--json",
        "--no-default-packs",
        "--cache-dir",
        cacheDir,
        "--minecraft-version",
        id,
        "--pack",
        "mine=modrinth:custom-project@1.2.3",
      );
      expect(child.status).toBe(0);
      const payload = JSON.parse(child.stdout) as {
        packs: Array<{ name: string; source: string; version?: string }>;
      };
      expect(payload.packs.map(pack => pack.name)).toEqual(["mine", "vanilla"]);
      expect(payload.packs[0]).toMatchObject({
        name: "mine",
        source: "modrinth:custom-project",
        version: "1.2.3",
      });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("reusing a default pack name replaces it in place", () => {
    const id = "26.4";
    const root = tempRoot();
    try {
      const cacheDir = seedCache(root, id);
      cacheModrinthPack(cacheDir, "rails-3d", "4.0.0", id);
      cacheModrinthPack(cacheDir, "redstone-tweaks", "2.5.6", id);
      const local = localPack(root);
      const child = runCli(
        "list-packs",
        "--json",
        "--cache-dir",
        cacheDir,
        "--minecraft-version",
        id,
        "--pack",
        `redstone-tweaks=dir:${local}`,
      );
      expect(child.status).toBe(0);
      const payload = JSON.parse(child.stdout) as {
        packs: Array<{ name: string; source: string; enable?: string[] }>;
      };
      expect(payload.packs.map(pack => pack.name)).toEqual(["redstone-dust", "3d-rails", "redstone-tweaks", "vanilla"]);
      expect(payload.packs[0]).toMatchObject({ name: "redstone-dust", source: "inline", path: "inline:redstone-dust" });
      expect(payload.packs[2]?.source).toBe("dir");
      expect(payload.packs[2]?.enable).toContain("blockstates/piston.json");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("rejects unsafe Modrinth project names", () => {
    const id = "26.4";
    const root = tempRoot();
    try {
      const cacheDir = seedCache(root, id);
      const child = runCli(
        "list-packs",
        "--json",
        "--no-default-packs",
        "--cache-dir",
        cacheDir,
        "--minecraft-version",
        id,
        "--pack",
        "evil=modrinth:../../escaped",
      );
      expect(child.status).toBe(1);
      expect(child.stderr).toContain("invalid Modrinth project");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("rejects the reserved vanilla pack name", () => {
    const id = "26.4";
    const root = tempRoot();
    try {
      const cacheDir = seedCache(root, id);
      const local = localPack(root);
      const child = runCli(
        "list-packs",
        "--json",
        "--no-default-packs",
        "--cache-dir",
        cacheDir,
        "--minecraft-version",
        id,
        "--pack",
        `vanilla=dir:${local}`,
      );
      expect(child.status).toBe(1);
      expect(child.stderr).toContain("duplicate pack name 'vanilla'");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("rejects duplicate explicit pack names", () => {
    const root = tempRoot();
    try {
      const local = localPack(root);
      const child = runCli(
        "list-packs",
        "--json",
        "--no-default-packs",
        "--pack",
        `same=dir:${local}`,
        "--pack",
        `same=dir:${local}`,
      );
      expect(child.status).toBe(1);
      expect(child.stderr).toContain("duplicate pack name 'same'");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("rejects sources without a supported prefix", () => {
    const child = runCli("list-packs", "--pack", "custom=../pack");
    expect(child.status).toBe(1);
    expect(child.stderr).toContain("--pack expects modrinth:project[@version] or dir:path");
  });
});
