import type { EmojiDef } from "#emoji/types";

/**
 * Fully grown/productive variants for the primary-emoji set. The base `<block>`
 * emoji stays at its canonical (young/empty) state; these add `_mature`.
 */
const MATURE_STATES: Array<[block: string, state: Record<string, string>]> = [
  ["shelf_mushroom", { age: "1", facing: "south" }],
  ["sweet_berry_bush", { age: "3" }],
  ["bamboo", { age: "1", leaves: "large" }],
  ["cave_vines", { berries: "true" }],
  ["cave_vines_plant", { berries: "true" }],
];

export const MATURE_BLOCKS = new Set(MATURE_STATES.map(([block]) => block));

const FULL_STATES: Array<[block: string, state: Record<string, string>]> = [
  ["bee_nest", { facing: "south", honey_level: "5" }],
  ["beehive", { facing: "south", honey_level: "5" }],
];

export const FULL_BLOCKS = new Set(FULL_STATES.map(([block]) => block));

export function matureDefs(): EmojiDef[] {
  return [
    ...MATURE_STATES.map(([block, state]) => ({
      name: `${block}_mature`,
      kind: "block" as const,
      block,
      state,
    })),
    ...FULL_STATES.map(([block, state]) => ({
      name: `${block}_full`,
      kind: "block" as const,
      block,
      state,
    })),
  ];
}
