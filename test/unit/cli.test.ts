import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import path from "node:path";

function runCli(...args: string[]) {
  return spawnSync(process.execPath, [path.resolve("src/cli.ts"), ...args], { encoding: "utf8" });
}

const failingCases = [
  ["render-emojis", "--size", "0"],
  ["render-inventory", "--size", "0"],
  ["render-sheet", "emojis", "--cell", "0"],
];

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
