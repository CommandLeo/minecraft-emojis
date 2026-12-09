import { COPPER_VARIANTS } from "#core/config";
import type { EmojiDef } from "#emoji/types";
import type { Dir, Element, Model, Vec3 } from "#packs/model";
import { DIR_VECTORS } from "#render/math";

import { bounds, boxCorners, dirFromVector, entityUpFaces, remapFaces } from "./entity-box.ts";

interface LocalBox {
  from: Vec3;
  to: Vec3;
  u0: number;
  v0: number;
  dims: [number, number, number];
}

/** CopperGolemModel.createBodyLayer(), standing pose, with part offsets baked in. */
const BOXES: LocalBox[] = [
  { from: [-4, -11, -3], to: [4, -5, 3], u0: 0, v0: 15, dims: [8, 6, 6] },
  { from: [-4, -16, -5], to: [4, -11, 5], u0: 0, v0: 0, dims: [8, 5, 10] },
  { from: [-1, -13, -6], to: [1, -10, -4], u0: 56, v0: 0, dims: [2, 3, 2] },
  { from: [-1, -20, -1], to: [1, -16, 1], u0: 37, v0: 8, dims: [2, 4, 2] },
  { from: [-2, -24, -2], to: [2, -20, 2], u0: 37, v0: 0, dims: [4, 4, 4] },
  { from: [-7, -12, -2], to: [-4, -2, 2], u0: 36, v0: 16, dims: [3, 10, 4] },
  { from: [4, -12, -2], to: [7, -2, 2], u0: 50, v0: 16, dims: [3, 10, 4] },
  { from: [-4, -5, -2], to: [0, 0, 2], u0: 0, v0: 27, dims: [4, 5, 4] },
  { from: [0, -5, -2], to: [4, 0, 2], u0: 16, v0: 27, dims: [4, 5, 4] },
];

/** Statue renderer: root flipped zRot=PI and yawed 180 to face the camera. */
function toWorld([x, y, z]: Vec3): Vec3 {
  return [8 + x, -y, 8 - z];
}

function localDir(world: Dir): Dir {
  const [x, y, z] = DIR_VECTORS[world];
  return dirFromVector([x, -y, -z]);
}

function statueModel(texture: string): Model {
  const points = BOXES.flatMap(box => boxCorners(box.from, box.to).map(toWorld));
  const { from: min, to: max } = bounds(points);
  const [minX, minY] = min;
  const [maxX, maxY] = max;
  const scale = Math.min(1, 16 / (maxX - minX), 16 / (maxY - minY));
  const midX = (minX + maxX) / 2;

  const fit = ([x, y, z]: Vec3): Vec3 => [(x - midX) * scale + 8, y * scale - minY * scale, (z - 8) * scale + 8];

  const elements: Element[] = BOXES.map(box => {
    const a = fit(toWorld(box.from));
    const b = fit(toWorld(box.to));
    const from: Vec3 = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
    const to: Vec3 = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
    const faces = remapFaces(entityUpFaces(box.u0, box.v0, box.dims, "#skin"), localDir);
    return { from, to, faces };
  });

  return { texture_size: [64, 64], textures: { skin: texture }, elements };
}

export function copperGolemStatueDefs(): EmojiDef[] {
  return COPPER_VARIANTS.map(variant => ({
    name: `${variant.prefix}copper_golem_statue`,
    kind: "model",
    model: statueModel(`entity/copper_golem/${variant.golem}`),
  }));
}
