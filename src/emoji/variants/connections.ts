import { baseBlockNames } from "#emoji/generate";
import { connectionFamily } from "#emoji/policy";
import type { EmojiDef } from "#emoji/types";
import { canonicalState, propertiesOf } from "#packs/blockstate";
import { HORIZONTAL_DIRS } from "#packs/model";
import type { PackResolver } from "#packs/resolver";

import { CONNECTION_SHADE } from "./shared.ts";

/**
 * One- and two-sided connection variants: a center post with an arm to the
 * left (west), right (east), or both.
 */
export function connectionDefs(resolver: PackResolver): EmojiDef[] {
  const defs: EmojiDef[] = [];
  for (const block of baseBlockNames(resolver)) {
    const family = connectionFamily(block);
    if (!family) continue;
    const blockstate = resolver.blockstate(block);
    if (!blockstate) continue;
    const properties = propertiesOf(blockstate);
    if (!properties.has("east") || !properties.has("west")) continue;
    const base = canonicalState(blockstate);

    const offState = { ...base };
    for (const key of HORIZONTAL_DIRS) {
      if (!properties.has(key)) continue;
      offState[key] = family === "wall" ? "none" : "false";
    }
    if (family === "wall" && properties.has("up")) offState.up = "true";

    for (const [suffix, sides] of [
      ["left", ["west"]],
      ["right", ["east"]],
      ["double", ["west", "east"]],
    ] as const) {
      const state = { ...offState };
      for (const side of sides) {
        // Low arms leave the center post standing slightly higher.
        state[side] = family === "wall" ? "low" : "true";
      }
      defs.push({
        name: `${block}_${suffix}`,
        kind: "block",
        block,
        state,
        connectionShade: CONNECTION_SHADE,
      });
    }
  }
  return defs;
}
