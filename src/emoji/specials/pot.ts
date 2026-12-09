import type { EmojiDef } from "#emoji/types";
import type { Dir, Element, FaceDef, Model, Vec3 } from "#packs/model";

/**
 * Default decorated pot: no sherd patterns. The vanilla model is mostly flat
 * planes (four sides, top and bottom) plus a raised neck; the body is shortened
 * from the vanilla 16px so the neck fits inside the 16px emoji cell.
 */
const SIDE_UV: [number, number, number, number] = [2, 0, 30, 32];
const BASE_TOP_UV: [number, number, number, number] = [0, 13, 14, 27];
const NECK_SIDE_UV: [number, number, number, number] = [8, 8, 16, 11];
const NECK_TOP_UV: [number, number, number, number] = [8, 0, 16, 8];

function box(from: Vec3, to: Vec3, faces: Partial<Record<Dir, FaceDef>>): Element {
  return { from, to, faces };
}

function potModel(): Model {
  const neckHeight = 3;
  const bodyTop = 16 - neckHeight;
  return {
    texture_size: [32, 32],
    textures: {
      side: "entity/decorated_pot/decorated_pot_side",
      base: "entity/decorated_pot/decorated_pot_base",
    },
    elements: [
      box([1, 0, 1], [15, bodyTop, 15], {
        south: { texture: "#side", uv: SIDE_UV },
        north: { texture: "#side", uv: SIDE_UV },
        east: { texture: "#side", uv: SIDE_UV },
        west: { texture: "#side", uv: SIDE_UV },
        up: { texture: "#base", uv: BASE_TOP_UV },
        down: { texture: "#base", uv: BASE_TOP_UV },
      }),
      box([4, bodyTop, 4], [12, 16, 12], {
        south: { texture: "#base", uv: NECK_SIDE_UV },
        north: { texture: "#base", uv: NECK_SIDE_UV },
        east: { texture: "#base", uv: NECK_SIDE_UV },
        west: { texture: "#base", uv: NECK_SIDE_UV },
        up: { texture: "#base", uv: NECK_TOP_UV },
      }),
    ],
  };
}

export function potDefs(): EmojiDef[] {
  return [{ name: "decorated_pot", kind: "model", model: potModel() }];
}
