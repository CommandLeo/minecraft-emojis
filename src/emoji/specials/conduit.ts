import type { EmojiDef } from "#emoji/types";

import { entityUpFaces } from "./entity-box.ts";

/** Inactive conduit: the centered 6x6x6 shell (ConduitRenderer createShellLayer). */
export function conduitDefs(): EmojiDef[] {
  return [
    {
      name: "conduit",
      kind: "model",
      model: {
        texture_size: [32, 16],
        textures: { shell: "entity/conduit/base" },
        elements: [{ from: [5, 5, 5], to: [11, 11, 11], faces: entityUpFaces(0, 0, [6, 6, 6], "#shell") }],
      },
    },
  ];
}
