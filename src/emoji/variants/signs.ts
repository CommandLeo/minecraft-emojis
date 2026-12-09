import { baseBlockNames } from "#emoji/generate";
import type { EmojiDef } from "#emoji/types";
import type { PackResolver } from "#packs/resolver";

/**
 * Hanging signs are flat, so the side view is a single `_side` emoji rather
 * than mirrored left/right variants. The standing sign's front view is named
 * `_front`; the wall sign's front is authored too so both views sit together.
 */
export function hangingSignDefs(resolver: PackResolver): EmojiDef[] {
  const defs: EmojiDef[] = [];
  for (const block of baseBlockNames(resolver)) {
    if (block.endsWith("_wall_hanging_sign")) {
      defs.push({
        name: `${block}_front`,
        kind: "block",
        block,
        state: { facing: "south" },
      });
      defs.push({
        name: `${block}_side`,
        kind: "block",
        block,
        state: { facing: "west" },
      });
    } else if (block.endsWith("_hanging_sign")) {
      defs.push({
        name: `${block}_front`,
        kind: "block",
        block,
        state: { attached: "false", rotation: "0" },
      });
      defs.push({
        name: `${block}_side`,
        kind: "block",
        block,
        state: { attached: "false", rotation: "4" },
      });
    }
  }
  return defs;
}
