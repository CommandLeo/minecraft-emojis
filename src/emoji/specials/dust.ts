import { blockParts } from "#emoji/render";
import type { BlockDef, EmojiDef } from "#emoji/types";
import type { PackResolver } from "#packs/resolver";

// Redstone wire tint from RedstoneWireBlock.COLORS (power 0 and 15).
const DUST_OFF: [number, number, number] = [76, 0, 0];
const DUST_ON: [number, number, number] = [255, 50, 0];

// Left-to-right line: connected east and west, no north/south stubs.
const LINE = { north: "none", east: "side", south: "none", west: "side" };

function dust(suffix: string, power: string, tint: [number, number, number], view: "south" | "top"): BlockDef {
  return {
    name: `redstone_dust_${suffix}`,
    kind: "block",
    block: "redstone_wire",
    state: { ...LINE, power },
    tints: [tint],
    view,
    covers: ["redstone_wire"],
  };
}

function hasSideGeometry(def: BlockDef, resolver: PackResolver): boolean {
  try {
    return blockParts(def, resolver).some(part =>
      (part.model.elements ?? []).some(
        element =>
          element.to[1] > element.from[1] ||
          Boolean(element.faces?.north || element.faces?.south || element.faces?.east || element.faces?.west),
      ),
    );
  } catch {
    return false;
  }
}

export function dustDefs(resolver: PackResolver): EmojiDef[] {
  const sides = [dust("off", "0", DUST_OFF, "south"), dust("on", "15", DUST_ON, "south")].filter(def =>
    hasSideGeometry(def, resolver),
  );
  return [...sides, dust("off_top", "0", DUST_OFF, "top"), dust("on_top", "15", DUST_ON, "top")];
}
