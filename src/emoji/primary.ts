import { DOUBLE_PLANT_BLOCKS, PRIMARY_OVERRIDES, isConnectionBlock, isRailBlock } from "./policy.ts";
import type { EmojiDef } from "./types.ts";
import { FULL_BLOCKS, MATURE_BLOCKS } from "./variants/mature.ts";

interface PrimaryRule {
  matches(block: string): boolean;
  /** Preferred suffixes; the first one present wins. */
  suffixes: readonly string[];
}

/**
 * Family rules in priority order. Each rule may list several suffixes when the
 * generator does not guarantee one form.
 */
const PRIMARY_RULES: readonly PrimaryRule[] = [
  // The head half carries the pillow texture.
  { matches: block => block.endsWith("_bed"), suffixes: ["_head"] },
  { matches: isConnectionBlock, suffixes: ["_double"] },
  // Closed top trapdoors are edge-on; the open vertical panel reads better.
  { matches: block => block.endsWith("_trapdoor"), suffixes: ["_bottom_front"] },
  { matches: block => block.endsWith("_door"), suffixes: ["_top_front"] },
  // Stairs read best from the side, where the step profile looks like an L.
  { matches: block => block.endsWith("_stairs"), suffixes: ["_bottom_left", "_bottom_right", "_bottom_front"] },
  { matches: block => block.endsWith("_slab"), suffixes: ["_bottom"] },
  {
    matches: block => block === "amethyst_cluster" || block === "ice_crystal" || block.endsWith("_amethyst_bud"),
    suffixes: ["_up"],
  },
  // Wall heads and banners read best on the left edge, facing right. Head
  // names follow the mount side (`_left`); banner names follow facing (`_right`).
  { matches: block => block.endsWith("_wall_head") || block.endsWith("_wall_skull"), suffixes: ["_left"] },
  { matches: block => block.endsWith("_wall_banner"), suffixes: ["_right"] },
  { matches: block => block.endsWith("copper_bulb"), suffixes: ["_off"] },
  { matches: block => block.endsWith("_chain"), suffixes: ["_horizontal"] },
  {
    matches: isRailBlock,
    suffixes: ["_straight_off_top", "_straight_top", "_straight_off", "_straight"],
  },
  { matches: block => block === "cauldron" || block === "composter", suffixes: ["_empty"] },
  { matches: block => block === "cocoa", suffixes: ["_2_front"] },
  { matches: block => block === "candle" || block.endsWith("_candle"), suffixes: ["_4"] },
  { matches: block => DOUBLE_PLANT_BLOCKS.has(block), suffixes: ["_top"] },
  // Rods have no front view; the upright one is the readable default.
  { matches: block => block === "end_rod" || block.endsWith("lightning_rod"), suffixes: ["_up"] },
  { matches: block => FULL_BLOCKS.has(block), suffixes: ["_full"] },
  { matches: block => MATURE_BLOCKS.has(block), suffixes: ["_mature"] },
];

/**
 * Chooses one emoji for a block from its candidate names, then falls back to
 * the plain name, the front view, the left side and the center post.
 */
function pickPrimary(block: string, names: Set<string>): string | null {
  const has = (suffix: string): boolean => names.has(`${block}${suffix}`);

  const override = PRIMARY_OVERRIDES[block];
  if (override && names.has(override)) return override;

  for (const rule of PRIMARY_RULES) {
    if (!rule.matches(block)) continue;
    for (const suffix of rule.suffixes) {
      if (has(suffix)) return `${block}${suffix}`;
    }
  }

  if (names.has(block)) return block;
  if (has("_front")) return `${block}_front`;
  if (has("_left")) return `${block}_left`;
  return names.values().next().value ?? null;
}

/**
 * Block id -> representative emoji name. Built from every definition's block,
 * its name when that names a block, and its `covers` list.
 */
export function buildPrimaryEmojis(blocks: readonly string[], emojis: readonly EmojiDef[]): Map<string, string> {
  const blockSet = new Set(blocks);
  const candidates = new Map<string, Set<string>>();
  const add = (block: string, name: string): void => {
    if (!blockSet.has(block)) return;
    let names = candidates.get(block);
    if (!names) candidates.set(block, (names = new Set()));
    names.add(name);
  };

  for (const def of emojis) {
    if (def.kind === "block") add(def.block, def.name);
    if (blockSet.has(def.name)) add(def.name, def.name);
    for (const block of def.covers ?? []) add(block, def.name);
  }

  const result = new Map<string, string>();
  for (const block of blocks) {
    const names = candidates.get(block);
    if (!names) continue;
    const name = pickPrimary(block, names);
    if (name) result.set(block, name);
  }
  return result;
}
