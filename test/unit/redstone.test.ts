import { describe, expect, test } from "bun:test";

import { pistonSpecialDefs } from "#emoji/specials/piston";
import type { EmojiDef } from "#emoji/types";
import { redstoneDefs } from "#emoji/variants/redstone";

function defOf(defs: EmojiDef[], name: string): Extract<EmojiDef, { kind: "block" }> {
  const def = defs.find(candidate => candidate.name === name);
  if (!def || def.kind !== "block") throw new Error(`missing block def ${name}`);
  return def;
}

describe("redstone side naming", () => {
  test("observer side variants follow the arrow direction", () => {
    const defs = redstoneDefs([]);
    expect(defOf(defs, "observer_left").state?.facing).toBe("east");
    expect(defOf(defs, "observer_right").state?.facing).toBe("west");
    expect(defOf(defs, "observer_up").state?.facing).toBe("down");
    expect(defOf(defs, "observer_down").state?.facing).toBe("up");
    expect(defOf(defs, "observer_front").state?.facing).toBe("south");
    expect(defOf(defs, "observer_back").state?.facing).toBe("north");
  });

  test("unextended piston side variants match their visible platform side", () => {
    const defs = redstoneDefs([]);
    for (const piston of ["piston", "sticky_piston"]) {
      expect(defOf(defs, `${piston}_left`).state?.facing, piston).toBe("east");
      expect(defOf(defs, `${piston}_right`).state?.facing, piston).toBe("west");
      expect(defOf(defs, `${piston}_up`).state?.facing, piston).toBe("up");
      expect(defOf(defs, `${piston}_down`).state?.facing, piston).toBe("down");
    }
  });

  test("command blocks use the visible side pattern direction", () => {
    const blocks = ["command_block", "repeating_command_block", "chain_command_block"];
    const defs = redstoneDefs(blocks);
    for (const block of blocks) {
      expect(defOf(defs, `${block}_left`).state?.facing, block).toBe("east");
      expect(defOf(defs, `${block}_right`).state?.facing, block).toBe("west");
      expect(defOf(defs, `${block}_front`).state?.facing, block).toBe("south");
      expect(defOf(defs, `${block}_up`).state?.facing, block).toBe("up");
      expect(defOf(defs, `${block}_down`).state?.facing, block).toBe("down");
    }
  });

  test("command blocks are omitted when they are not in the block list", () => {
    expect(redstoneDefs([]).some(def => def.name.startsWith("command_block_"))).toBe(false);
  });

  test("extended pistons and heads keep facing-based sides", () => {
    const defs = pistonSpecialDefs();
    for (const name of ["piston_extended", "piston_head", "sticky_piston_head"]) {
      expect(defOf(defs, `${name}_left`).state?.facing, name).toBe("west");
      expect(defOf(defs, `${name}_right`).state?.facing, name).toBe("east");
    }
  });
});
