import type { BlockDef, EmojiDef } from "#emoji/types";

/** Connection pieces sit subtly behind the core post under either shading mode. */
export const CONNECTION_SHADE = 0.8;

type Extra = Partial<Omit<BlockDef, "name" | "kind" | "block">>;

/** Rotational block variant: the block faces `facing`, seen from the side. */
export function facing(
  name: string,
  block: string,
  facingValue: string,
  state: Record<string, string> = {},
  extra: Extra = {},
): EmojiDef {
  return {
    name,
    kind: "block",
    block,
    view: "south",
    ...extra,
    state: { facing: facingValue, ...state, ...extra.state },
  };
}

export function railDef(
  name: string,
  block: string,
  shape: string,
  powered?: "off" | "on",
  modelRef?: string,
): EmojiDef {
  return {
    name,
    kind: "block",
    block,
    view: "east",
    modelRef,
    state: { shape, ...(powered ? { powered: powered === "on" ? "true" : "false" } : {}) },
  };
}
