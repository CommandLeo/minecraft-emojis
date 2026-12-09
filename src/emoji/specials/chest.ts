import { COPPER_VARIANTS } from "#core/config";
import type { EmojiDef } from "#emoji/types";
import type { Dir, Model } from "#packs/model";

import { entityBox } from "./entity-box.ts";

/**
 * Chests are block entities (ChestModel.java): no block-model geometry. The
 * entity model maps 1:1 into block space (y-up, native facing south — latch at
 * +z). Three parts: base (texOffs 0,19), lid (0,0) and the latch (0,0), which
 * protrudes 1px past the body front (its z offset makes it span z 15..16).
 *
 * Double halves are named by VIEWER position (left half = west block when
 * facing the front). Vanilla's own naming is chest-perspective and inverted:
 * ChestType.LEFT connects west (getClockWise), so it is the east block — the
 * viewer's right half, with no east face and its latch at the inner seam edge.
 */
function chestModel(texture: string, kind: "single" | "left" | "right"): Model {
  const shell = `entity/chest/${texture}${kind === "single" ? "" : `_${kind}`}`;
  const width = kind === "single" ? 14 : 15;
  const x0 = kind === "left" ? 1 : 0;
  const x1 = kind === "left" ? 16 : 15;
  const skip: Dir[] = kind === "left" ? ["east"] : kind === "right" ? ["west"] : [];
  const latchX0 = kind === "single" ? 6.5 : kind === "left" ? 15 : 0;
  const latchX1 = latchX0 + (kind === "single" ? 2 : 1);
  return {
    texture_size: [64, 64],
    textures: { shell },
    elements: [
      entityBox([x0, 0, 1], [x1, 10, 15], 0, 19, [width, 10, 14], "#shell", skip),
      entityBox([x0, 9, 1], [x1, 14, 15], 0, 0, [width, 5, 14], "#shell", skip),
      entityBox([latchX0, 7, 15], [latchX1, 11, 16], 0, 0, [kind === "single" ? 2 : 1, 4, 1], "#shell"),
    ],
  };
}

function chestSet(name: string, texture: string, doubles = true): EmojiDef[] {
  const defs: EmojiDef[] = [{ name, kind: "model", model: chestModel(texture, "single") }];
  if (doubles) {
    defs.push({ name: `${name}_double_left`, kind: "model", model: chestModel(texture, "left") });
    defs.push({ name: `${name}_double_right`, kind: "model", model: chestModel(texture, "right") });
  }
  return defs;
}

export function chestDefs(): EmojiDef[] {
  const defs = [
    ...chestSet("chest", "normal"),
    ...chestSet("trapped_chest", "trapped"),
    ...chestSet("ender_chest", "ender", false),
  ];
  for (const variant of COPPER_VARIANTS) {
    defs.push(...chestSet(`${variant.prefix}copper_chest`, variant.texture));
  }
  return defs;
}
