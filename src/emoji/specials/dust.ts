import type { EmojiDef } from "#emoji/types";

// Redstone wire tint, ported from RedStoneWireBlock.COLORS (power 0 and 15).
const DUST_OFF: [number, number, number] = [77, 0, 0];
const DUST_ON: [number, number, number] = [255, 51, 0];

// Left-to-right line: connected east and west, no north/south stubs.
const LINE = { north: "none", east: "side", south: "none", west: "side" };

function dust(suffix: string, power: string, tint: [number, number, number], view: "south" | "top"): EmojiDef {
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

export function dustDefs(): EmojiDef[] {
  return [
    dust("off", "0", DUST_OFF, "south"),
    dust("on", "15", DUST_ON, "south"),
    dust("off_top", "0", DUST_OFF, "top"),
    dust("on_top", "15", DUST_ON, "top"),
  ];
}
