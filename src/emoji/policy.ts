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

/** Exact block IDs, or `*suffix` patterns, are matched by one helper. */
function matchesBlock(block: string, patterns: readonly string[]): boolean {
  return patterns.some(pattern => (pattern.startsWith("*") ? block.endsWith(pattern.slice(1)) : block === pattern));
}

/** Blocks whose side views are hard to read; only the front view is generated. */
const FRONT_ONLY = [
  "big_dripleaf",
  "big_dripleaf_stem",
  "calibrated_sculk_sensor",
  "small_dripleaf",
  "stonecutter",
  "*_fence_gate",
  "*_hanging_sign",
];

/** Rods read end-on from the front; the side and vertical views carry the shape. */
const NO_FRONT = ["end_rod", "lightning_rod", "*_lightning_rod"];

/** Double plants split into a bottom and a top emoji. */
export const DOUBLE_PLANT_BLOCKS = new Set(["large_fern", "lilac", "peony", "rose_bush", "sunflower", "tall_grass"]);

/** Blocks that skip generated direction views, using explicit views or one default rotation. */
const NO_DIRECTIONS = ["anvil", "cocoa", "*_bed", "*_wall_fan", "*_anvil", "*_glazed_terracotta"];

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
  // Wall torches and tripwire hooks read better than the edge-on front view.
  copper_wall_torch: "copper_wall_torch_left",
  redstone_wall_torch: "redstone_torch_wall_left",
  soul_wall_torch: "soul_wall_torch_left",
  tripwire_hook: "tripwire_hook_left",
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

export function isFrontOnlyBlock(block: string): boolean {
  return matchesBlock(block, FRONT_ONLY);
}

export function isNoFrontBlock(block: string): boolean {
  return matchesBlock(block, NO_FRONT);
}

export function isNoDirectionBlock(block: string): boolean {
  return matchesBlock(block, NO_DIRECTIONS);
}
