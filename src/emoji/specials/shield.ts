import type { EmojiDef } from "#emoji/types";
import type { Dir, Element, Model, Vec3 } from "#packs/model";
import { DIR_VECTORS } from "#render/math";

import { bounds, boxCorners, dirFromVector, entityUpFaces, remapFaces } from "./entity-box.ts";

/**
 * ShieldModel.java: plate (texOffs 0,0) and handle (texOffs 26,0). The special
 * renderer applies a y/z flip (DEFAULT_TRANSFORMATION), so author the boxes in
 * block space the same way the banner does.
 */
interface LocalBox {
  from: Vec3;
  to: Vec3;
  u0: number;
  v0: number;
  dims: [number, number, number];
}

const BOXES: LocalBox[] = [
  { from: [-6, -11, -2], to: [6, 11, -1], u0: 0, v0: 0, dims: [12, 22, 1] },
  { from: [-1, -3, -1], to: [1, 3, 5], u0: 26, v0: 0, dims: [2, 6, 6] },
];

/** The undecorated shield texture the special renderer uses without patterns. */
const SHELL = "entity/shield/shield_base_nopattern";

const point = ([x, y, z]: Vec3): Vec3 => [8 + x, 8 - y, 8 - z];

const localDir = (dir: Dir): Dir => {
  const [x, y, z] = DIR_VECTORS[dir];
  return dirFromVector([x, -y, -z]);
};

function shieldModel(): Model {
  const tables = BOXES.map(box => entityUpFaces(box.u0, box.v0, box.dims, "#shield"));
  const elements: Element[] = BOXES.map((box, index) => {
    const points = boxCorners(box.from, box.to).map(point);
    return { ...bounds(points), faces: remapFaces(tables[index]!, localDir) };
  });
  return { texture_size: [64, 64], textures: { shield: SHELL }, elements };
}

export function shieldDefs(): EmojiDef[] {
  return [{ name: "shield", kind: "model", bannerSurface: "shield", model: shieldModel() }];
}
