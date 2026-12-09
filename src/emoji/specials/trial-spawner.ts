import type { EmojiDef } from "#emoji/types";

/**
 * The trial spawner's block model is a full cube plus an inverted inner copy.
 * An emoji only needs the flat front face.
 */
export function trialSpawnerDefs(): EmojiDef[] {
  return [
    {
      name: "trial_spawner",
      kind: "model",
      model: {
        texture_size: [16, 16],
        textures: { side: "block/trial_spawner_side_active" },
        elements: [
          {
            from: [0, 0, 16],
            to: [16, 16, 16],
            faces: { south: { texture: "#side", uv: [0, 0, 16, 16] } },
          },
        ],
      },
    },
  ];
}
