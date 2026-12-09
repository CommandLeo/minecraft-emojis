import { DYE_COLORS } from "#core/config";
import type { EmojiDef } from "#emoji/types";
import type { Model } from "#packs/model";

/**
 * Closed shulker box built from the shulker entity model (ShulkerModel.java):
 * the block's own model has no geometry (block-entity render). Base box
 * 16x8x16 (texOffs 0,28) + the full 16x12x16 lid (texOffs 0,0) overlapping it
 * by 4px like the entity model does when closed. In the overlap band the lid's
 * side rows have transparent centers and the base's rows transparent edges —
 * the interlocking halves draw the shell's closed seam, so both must be
 * rendered at full height for the sides to come out opaque.
 */
function shulkerModel(color: string): Model {
  const shell = color ? `entity/shulker/shulker_${color}` : "entity/shulker/shulker";
  const texture = { texture: "#shell" } as const;
  return {
    texture_size: [64, 64],
    textures: { shell },
    elements: [
      {
        from: [0, 0, 0],
        to: [16, 8, 16],
        faces: {
          down: { ...texture, uv: [48, 28, 32, 44] },
          up: { ...texture, uv: [32, 44, 16, 28] },
          north: { ...texture, uv: [16, 44, 32, 52] },
          south: { ...texture, uv: [48, 44, 64, 52] },
          west: { ...texture, uv: [0, 44, 16, 52] },
          east: { ...texture, uv: [32, 44, 48, 52] },
        },
      },
      {
        from: [0, 4, 0],
        to: [16, 16, 16],
        faces: {
          up: { ...texture, uv: [32, 16, 16, 0] },
          north: { ...texture, uv: [16, 16, 32, 28] },
          south: { ...texture, uv: [48, 16, 64, 28] },
          west: { ...texture, uv: [0, 16, 16, 28] },
          east: { ...texture, uv: [32, 16, 48, 28] },
        },
      },
    ],
  };
}

export function shulkerDefs(): EmojiDef[] {
  const defs: EmojiDef[] = [{ name: "shulker_box", kind: "model", model: shulkerModel("") }];
  for (const color of DYE_COLORS) {
    defs.push({
      name: `${color}_shulker_box`,
      kind: "model",
      model: shulkerModel(color),
    });
  }
  return defs;
}
