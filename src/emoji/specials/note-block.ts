import type { EmojiDef } from "#emoji/types";
import type { Model } from "#packs/model";
import type { PackResolver } from "#packs/resolver";

/**
 * Plain cube_all model over an explicit texture ref. Used for blocks whose
 * vanilla look must bypass an overriding blockstate (RT's note block overlays).
 */
function cubeAll(texture: string): Model {
  const face = { texture: "#all" } as const;
  return {
    textures: { all: texture },
    elements: [
      {
        from: [0, 0, 0],
        to: [16, 16, 16],
        faces: { down: face, up: face, north: face, south: face, west: face, east: face },
      },
    ],
  };
}

/**
 * Redstone Tweaks ships these textures; vanilla only has block/note_block. When
 * the pack is skipped the generated note_block emoji already covers the block.
 */
export function noteBlockDefs(resolver: PackResolver): EmojiDef[] {
  if (!resolver.texture("block/note_block/unpowered")) return [];
  return [
    {
      name: "note_block",
      kind: "model",
      model: cubeAll("block/note_block/unpowered"),
    },
    {
      name: "note_block_on",
      kind: "model",
      model: cubeAll("block/note_block/powered"),
    },
  ];
}
