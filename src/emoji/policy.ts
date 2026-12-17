import type { Rgb } from "#packs/tint";

/**
 * Naming and view policy shared by direction generation, item sprites and
 * primary selection. Keeping these lists here makes each hardcoded exception
 * visible in one place instead of scattered through the generators.
 */

/** Blocks whose left and right sides use the same texture; one `side` view. */
export const SIDE_SYMMETRIC_BLOCKS = new Set([
  "barrel",
  "beehive",
  "bee_nest",
  "furnace",
  "blast_furnace",
  "smoker",
  "carved_pumpkin",
  "jack_o_lantern",
  "campfire",
  "soul_campfire",
]);

/** Blocks whose side views are hard to read; only the front view is generated. */
export const FRONT_ONLY_SUFFIXES = ["_fence_gate", "_hanging_sign"];
export const FRONT_ONLY_BLOCKS = new Set(["big_dripleaf", "big_dripleaf_stem", "stonecutter"]);

/** Wall torches store the side they point away from, so their left and right views swap. */
export const MIRRORED_SIDE_BLOCKS = new Set(["wall_torch", "soul_wall_torch", "copper_wall_torch"]);

/** Rods read end-on from the front; the side and vertical views carry the shape. */
const NO_FRONT_SUFFIXES = ["_lightning_rod"];
const NO_FRONT_BLOCKS = new Set(["end_rod", "lightning_rod"]);

/** Double plants split into a bottom and a top emoji. */
export const DOUBLE_PLANT_BLOCKS = new Set(["large_fern", "lilac", "peony", "rose_bush", "sunflower", "tall_grass"]);

/** Blocks that skip generated direction views, using explicit views or one default rotation. */
export const NO_DIRECTION_SUFFIXES = ["_bed", "_wall_fan", "_anvil", "_glazed_terracotta"];
export const NO_DIRECTION_BLOCKS = new Set(["anvil", "cocoa"]);

/** Flat ground cover: the top view is the only readable one. */
export const TOP_ONLY_VIEWS: Record<string, { tint?: Rgb }> = {
  leaf_litter: { tint: [92, 60, 50] },
  pink_petals: {},
  wildflowers: {},
};

/** Blocks drawn by explicit specials instead of a generated base. */
export const GENERATED_SKIP_BLOCKS = new Set(["redstone_wire"]);

/** Blocks the canonical state leaves unlit; the flame is the point of the emoji. */
export const LIT_BLOCKS = new Set(["campfire", "soul_campfire"]);

/** Explicit primary emojis that the family rules cannot infer. */
export const PRIMARY_OVERRIDES: Record<string, string> = {
  attached_melon_stem: "attached_melon_stem_right",
  attached_pumpkin_stem: "attached_pumpkin_stem_right",
  comparator: "comparator_compare_off_right",
  hopper: "hopper_down",
  piston_head: "piston_head_right",
  redstone_wire: "redstone_dust_off",
  repeater: "repeater_1_off_right",
  // A wall torch reads better than the edge-on front view.
  copper_wall_torch: "copper_wall_torch_left",
  redstone_wall_torch: "redstone_torch_wall_left",
  soul_wall_torch: "soul_wall_torch_left",
  wall_torch: "wall_torch_left",
};

export type ConnectionFamily = "wall" | "fence" | "pane" | "bars";

export function connectionFamily(block: string): ConnectionFamily | null {
  if (block.endsWith("_wall")) return "wall";
  if (block.endsWith("_fence") && !block.endsWith("_fence_gate")) return "fence";
  if (block.endsWith("_pane")) return "pane";
  if (block.endsWith("_bars")) return "bars";
  return null;
}

export function isConnectionBlock(block: string): boolean {
  return connectionFamily(block) !== null;
}

export function isRailBlock(block: string): boolean {
  return block === "rail" || block.endsWith("_rail");
}

export function isTopOnlyBlock(block: string): boolean {
  return Object.hasOwn(TOP_ONLY_VIEWS, block);
}

export function isNoFrontBlock(block: string): boolean {
  return NO_FRONT_BLOCKS.has(block) || NO_FRONT_SUFFIXES.some(suffix => block.endsWith(suffix));
}
