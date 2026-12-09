import type { EmojiDef } from "#emoji/types";
import type { Element } from "#packs/model";

/**
 * Vanilla's piston head model carries an arm element [6,6,4]->[10,10,20] that
 * overflows 4px into the base cell (clipped away in the head emoji). The
 * extended base emoji restores that piece in its front gap (z 0..4) with
 * continuing UVs (u=4 at the shared boundary on west/east, v=3->4 / v=1->0 on
 * up/down), so a base emoji placed next to a head emoji shows a continuous arm.
 */
const PISTON_ARM_PIECE: Element = {
  from: [6, 6, 0],
  to: [10, 10, 4],
  faces: {
    west: { uv: [4, 4, 0, 0], texture: "#side" },
    east: { uv: [0, 0, 4, 4], texture: "#side" },
    up: { uv: [0, 3, 16, 4], texture: "#side" },
    down: { uv: [0, 0, 16, 1], texture: "#side" },
  },
};

export function pistonSpecialDefs(): EmojiDef[] {
  const defs: EmojiDef[] = [];

  defs.push({
    name: "piston_head_front",
    kind: "block",
    block: "piston_head",
    state: { facing: "south", short: "false", type: "normal" },
  });

  for (const [suffix, direction] of [
    ["left", "west"],
    ["right", "east"],
  ] as const) {
    defs.push({
      name: `piston_extended_${suffix}`,
      kind: "block",
      block: "piston",
      state: { facing: direction, extended: "true" },
      extraElements: [PISTON_ARM_PIECE],
    });
    defs.push({
      name: `piston_head_${suffix}`,
      kind: "block",
      block: "piston_head",
      state: { facing: direction, short: "false", type: "normal" },
    });
    defs.push({
      name: `sticky_piston_head_${suffix}`,
      kind: "block",
      block: "piston_head",
      state: { facing: direction, short: "false", type: "sticky" },
    });
  }

  // Vertical facings: the head model's arm-face UVs don't survive the x-rotation
  // gracefully, so up/down are the approved left render rotated 90°.
  const rotations: Array<[string, string, "cw" | "ccw"]> = [
    ["piston_extended_up", "piston_extended_left", "cw"],
    ["piston_extended_down", "piston_extended_left", "ccw"],
    ["piston_head_up", "piston_head_left", "cw"],
    ["piston_head_down", "piston_head_left", "ccw"],
    ["sticky_piston_head_up", "sticky_piston_head_left", "cw"],
    ["sticky_piston_head_down", "sticky_piston_head_left", "ccw"],
  ];
  for (const [name, from, angle] of rotations) {
    defs.push({ name, kind: "rotate", from, angle });
  }

  return defs;
}
