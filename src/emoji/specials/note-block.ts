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
 * Redstone Tweaks ships these textures; vanilla only has block/note_block. Newer
 * releases drop the unpowered texture and item model, leaving the generated
 * vanilla note_block emoji in place while still supplying the powered look.
 */
export function noteBlockDefs(resolver: PackResolver): EmojiDef[] {
  const defs: EmojiDef[] = [];
  if (resolver.texture("block/note_block/unpowered")) {
    defs.push({
      name: "note_block",
      kind: "model",
      model: cubeAll("block/note_block/unpowered"),
    });
  }
  if (resolver.texture("block/note_block/powered")) {
    defs.push({
      name: "note_block_on",
      kind: "model",
      model: cubeAll("block/note_block/powered"),
    });
  }
  return defs;
}
