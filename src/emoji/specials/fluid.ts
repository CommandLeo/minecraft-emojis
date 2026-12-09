import type { EmojiDef } from "#emoji/types";
import type { Model } from "#packs/model";

/**
 * Fluids render via code (no block-model elements in the jar): a synthetic cube
 * at the source height (8/9 of a block ≈ 14.2, FluidRenderer's 0.888).
 * water_still is grayscale with alpha 180, so vanilla's default biome tint is
 * applied; lava_still is already colored and fullbright.
 */
function fluidModel(texture: string): Model {
  const face = { texture: "#fluid" };
  return {
    textures: { fluid: texture },
    elements: [
      {
        from: [0, 0, 0],
        to: [16, 14.2, 16],
        faces: { down: face, up: face, north: face, south: face, west: face, east: face },
      },
    ],
  };
}

export function fluidDefs(): EmojiDef[] {
  return [
    {
      name: "water_source",
      kind: "model",
      model: fluidModel("block/water_still"),
      tint: [63, 118, 228],
      covers: ["water", "bubble_column"],
    },
    {
      name: "lava_source",
      kind: "model",
      model: fluidModel("block/lava_still"),
      covers: ["lava"],
    },
  ];
}
