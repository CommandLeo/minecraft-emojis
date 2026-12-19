import { sideFacings } from "#emoji/directions";
import { DOUBLE_PLANT_BLOCKS, LIT_BLOCKS, TOP_ONLY_VIEWS } from "#emoji/policy";
import type { EmojiDef } from "#emoji/types";
import { canonicalState } from "#packs/blockstate";
import type { PackResolver } from "#packs/resolver";

import { baseBlockNames } from "../generate.ts";
import { facing } from "./shared.ts";

/**
 * Explicit variants and block states that the generated set cannot infer.
 * Canonical definitions (plain cubes, colored families, logs, leaves, ...) are
 * generated automatically and are not listed here.
 */
export function familyDefs(blocks: readonly string[], resolver: PackResolver): EmojiDef[] {
  const defs: EmojiDef[] = [];

  // --- barrels --------------------------------------------------------------
  // The side texture is symmetric, so one side view covers both directions.
  defs.push(facing("barrel_front", "barrel", "south", { open: "false" }));
  defs.push(facing("barrel_side", "barrel", "east", { open: "false" }));
  defs.push(facing("barrel_up", "barrel", "up", { open: "false" }));
  defs.push(facing("barrel_down", "barrel", "down", { open: "false" }));

  // --- cocoa ----------------------------------------------------------------
  // Every growth stage in each side view; ripe pods are the primary.
  for (const age of ["0", "1", "2"]) {
    for (const [suffix, blockFacing] of [
      ["left", "west"],
      ["right", "east"],
      ["front", "south"],
    ] as const) {
      defs.push({
        name: `cocoa_${age}_${suffix}`,
        kind: "block",
        block: "cocoa",
        state: { age, facing: blockFacing },
      });
    }
  }

  // --- candles --------------------------------------------------------------
  // One emoji per candle count; four candles is the primary state.
  for (const block of blocks.filter(candidate => candidate === "candle" || candidate.endsWith("_candle"))) {
    for (const count of ["1", "2", "3", "4"]) {
      defs.push({
        name: `${block}_${count}`,
        kind: "block",
        block,
        state: { candles: count, lit: "false" },
      });
    }
  }

  // --- double plants --------------------------------------------------------
  // The upper half of a sunflower carries its flower on an east-facing plane, so
  // every top renders from the east; the other tops are symmetric crosses.
  for (const block of blocks.filter(candidate => DOUBLE_PLANT_BLOCKS.has(candidate))) {
    defs.push({ name: `${block}_bottom`, kind: "block", block, state: { half: "lower" } });
    defs.push({ name: `${block}_top`, kind: "block", block, state: { half: "upper" }, view: "east" });
  }

  // --- cauldron & composter -------------------------------------------------
  defs.push({ name: "cauldron", kind: "block", block: "cauldron" });
  defs.push({
    name: "water_cauldron",
    kind: "block",
    block: "water_cauldron",
    state: { level: "1" },
  });
  defs.push({
    name: "composter_empty",
    kind: "block",
    block: "composter",
    state: { level: "0" },
  });
  defs.push({
    name: "composter_level1",
    kind: "block",
    block: "composter",
    state: { level: "1" },
  });

  // --- fence gates ----------------------------------------------------------
  // Closed and open fronts; both are authored so the gate family stays together.
  for (const block of blocks.filter(candidate => candidate.endsWith("_fence_gate"))) {
    defs.push({
      name: `${block}_front`,
      kind: "block",
      block,
      state: { facing: "south", in_wall: "false", open: "false" },
    });
    defs.push({
      name: `${block}_open`,
      kind: "block",
      block,
      state: { facing: "south", in_wall: "false", open: "true" },
    });
  }

  // --- bee nests ------------------------------------------------------------
  // The empty hive's directional views; `_full` (honey_level 5) is the primary.
  for (const block of blocks.filter(candidate => candidate === "beehive" || candidate === "bee_nest")) {
    for (const [suffix, direction] of [
      ["front", "south"],
      ["side", "east"],
    ] as const) {
      defs.push({ name: `${block}_${suffix}`, kind: "block", block, state: { facing: direction, honey_level: "0" } });
    }
  }

  // --- shelf mushrooms ------------------------------------------------------
  // The young directional views; `_mature` (age 1) is the primary.
  for (const block of blocks.filter(candidate => candidate === "shelf_mushroom")) {
    const sides = sideFacings(resolver, block, { age: "0" });
    for (const [suffix, direction] of [
      ["front", "south"],
      ["left", sides.left],
      ["right", sides.right],
    ] as const) {
      defs.push({ name: `${block}_${suffix}`, kind: "block", block, state: { age: "0", facing: direction } });
    }
  }

  // --- tripwire -------------------------------------------------------------
  // A placed string reads as a horizontal line, not the canonical vertical one.
  defs.push({
    name: "tripwire",
    kind: "block",
    block: "tripwire",
    state: {
      attached: "false",
      east: "true",
      north: "false",
      powered: "false",
      south: "false",
      west: "true",
    },
    fallback: true,
  });

  // --- beds -----------------------------------------------------------------
  // Two halves only, side-on: the head half carries the pillow texture.
  for (const block of blocks.filter(candidate => candidate.endsWith("_bed"))) {
    for (const part of ["foot", "head"] as const) {
      defs.push({
        name: `${block}_${part}`,
        kind: "block",
        block,
        state: { facing: "west", part },
      });
    }
  }

  // --- coral wall fans ------------------------------------------------------
  // Flat fans are invisible edge-on, so each side is viewed from the wall it
  // faces. The regular fan keeps its generated front view.
  for (const block of blocks.filter(candidate => candidate.endsWith("_coral_wall_fan"))) {
    defs.push({
      name: `${block}_left`,
      kind: "block",
      block,
      view: "top",
      state: { facing: "east" },
    });
    defs.push({
      name: `${block}_right`,
      kind: "block",
      block,
      view: "top",
      state: { facing: "west" },
    });
  }

  // --- anvils ---------------------------------------------------------------
  // The two generated side views are mirrored duplicates; keep the profile as
  // the front emoji and the end-on view as the side.
  for (const anvil of blocks.filter(block => block === "anvil" || block.endsWith("_anvil"))) {
    defs.push({ name: `${anvil}_front`, kind: "block", block: anvil, state: { facing: "west" } });
    defs.push({ name: `${anvil}_side`, kind: "block", block: anvil, state: { facing: "south" } });
  }

  // Flat ground cover reads from the top; leaf litter also carries the
  // default dry-foliage tint because its texture is grayscale.
  for (const [block, view] of Object.entries(TOP_ONLY_VIEWS)) {
    defs.push({ name: block, kind: "block", block, view: "top", tint: view.tint });
  }

  // --- chains ---------------------------------------------------------------
  // Primary view: horizontal chain. The vertical canonical model stays.
  for (const chain of blocks.filter(block => block.endsWith("_chain"))) {
    defs.push({
      name: `${chain}_horizontal`,
      kind: "block",
      block: chain,
      state: { axis: "x" },
    });
  }

  return defs;
}

/**
 * Logs, stripped logs, stems and bamboo blocks. The generated base renders the
 * bark side; the top view shows the inner end grain. Kept outside the explicit
 * overrides so the shared-model dedup does not drop the bark base emoji.
 */
export function logTopDefs(blocks: readonly string[]): EmojiDef[] {
  const columns = new Set([
    "crimson_stem",
    "stripped_crimson_stem",
    "warped_stem",
    "stripped_warped_stem",
    "bamboo_block",
    "stripped_bamboo_block",
  ]);
  return blocks
    .filter(block => block.endsWith("_log") || columns.has(block))
    .map(block => ({ name: `${block}_top`, kind: "block", block, state: { axis: "y" }, view: "top" }));
}

/**
 * Campfires. The canonical state forces the flame (see `generatedState`), so
 * both the lit views and the unlit logs are explicit definitions; authoring
 * all four keeps the family together in the emoji order.
 */
export function campfireDefs(resolver: PackResolver): EmojiDef[] {
  const defs: EmojiDef[] = [];
  for (const block of baseBlockNames(resolver).filter(name => LIT_BLOCKS.has(name))) {
    const blockstate = resolver.blockstate(block);
    if (!blockstate) continue;
    const lit = { ...canonicalState(blockstate), lit: "true" };
    // The fire is gone when unlit, but the logs stay symmetric: front and side.
    for (const [suffix, direction] of [
      ["front", "south"],
      ["side", "east"],
    ] as const) {
      defs.push({ name: `${block}_${suffix}`, kind: "block", block, state: { ...lit, facing: direction } });
      defs.push({
        name: `${block}_off_${suffix}`,
        kind: "block",
        block,
        state: { ...lit, lit: "false", facing: direction },
      });
    }
  }
  return defs;
}

/**
 * Scaffolding with nothing beneath it. The blockstate swaps in the model with a
 * bottom platform, so the emoji shows the shelf a floating scaffold gets.
 */
export function scaffoldingDefs(resolver: PackResolver): EmojiDef[] {
  const blockstate = resolver.blockstate("scaffolding");
  if (!blockstate) return [];
  return [
    {
      name: "scaffolding_bottom",
      kind: "block",
      block: "scaffolding",
      state: { ...canonicalState(blockstate), bottom: "true" },
    },
  ];
}
