import { DYE_COLORS, type DyeColor } from "#core/config";
import type { EmojiDef } from "#emoji/types";
import type { Dir, Element, Model, Vec3 } from "#packs/model";
import type { Rgb } from "#packs/tint";
import { DIR_VECTORS } from "#render/math";

import { bounds, boxCorners, dirFromVector, entityUpFaces, remapFaces } from "./entity-box.ts";

/** Vanilla DyeColor.getTextureDiffuseColor values. */
const DYE_TINTS: Record<DyeColor, Rgb> = {
  white: [250, 250, 250],
  orange: [249, 128, 29],
  magenta: [199, 78, 189],
  light_blue: [58, 179, 218],
  yellow: [254, 216, 61],
  lime: [128, 199, 31],
  pink: [243, 139, 170],
  gray: [71, 79, 82],
  light_gray: [157, 157, 151],
  cyan: [22, 156, 156],
  purple: [137, 50, 184],
  blue: [60, 68, 170],
  brown: [131, 84, 50],
  green: [94, 124, 22],
  red: [176, 46, 38],
  black: [29, 29, 33],
};

interface LocalBox {
  from: Vec3;
  to: Vec3;
  u0: number;
  v0: number;
  dims: [number, number, number];
  texture: "#wood" | "#cloth";
  tinted?: boolean;
}

interface Placement {
  point(point: Vec3, shiftY: number): Vec3;
  localDir(world: Dir): Dir;
}

/** Vanilla banner renderer: scale 2/3 and translation (8, 0, 8) px. */
const S = 2 / 3;

const STANDING_SHIFT = -(S * 44 - 16);
const WALL_SHIFT = 16 - S * 20.5;

const ROTATIONS: Record<"front" | "left" | "right", Placement> = {
  // The model's face is +z; no yaw.
  front: {
    point: ([x, y, z]: Vec3, shiftY: number): Vec3 => [8 + S * x, -S * y + shiftY, 8 - S * z],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return dirFromVector([x, -y, -z]);
    },
  },
  // Facing west: standing `_left`, while a wall banner's mount sits on the right edge.
  left: {
    point: ([x, y, z]: Vec3, shiftY: number): Vec3 => [8 + S * z, -S * y + shiftY, 8 + S * x],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return dirFromVector([z, -y, x]);
    },
  },
  // Facing east: standing `_right`, while a wall banner's mount sits on the left edge.
  right: {
    point: ([x, y, z]: Vec3, shiftY: number): Vec3 => [8 - S * z, -S * y + shiftY, 8 - S * x],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return dirFromVector([-z, -y, -x]);
    },
  },
};

const WOOD_BOXES: LocalBox[] = [
  { from: [-1, -42, -1], to: [1, 0, 1], u0: 44, v0: 0, dims: [2, 42, 2], texture: "#wood" },
];

const STANDING_BOXES: LocalBox[] = [
  ...WOOD_BOXES,
  { from: [-10, -44, -1], to: [10, -42, 1], u0: 0, v0: 42, dims: [20, 2, 2], texture: "#wood" },
  { from: [-10, -44, -2], to: [10, -4, -1], u0: 0, v0: 0, dims: [20, 40, 1], texture: "#cloth", tinted: true },
];

const WALL_BOXES: LocalBox[] = [
  { from: [-10, -20.5, 9.5], to: [10, -18.5, 11.5], u0: 0, v0: 42, dims: [20, 2, 2], texture: "#wood" },
  { from: [-10, -20.5, 8.5], to: [10, 19.5, 9.5], u0: 0, v0: 0, dims: [20, 40, 1], texture: "#cloth", tinted: true },
];

function bannerModel(boxes: LocalBox[], rotation: keyof typeof ROTATIONS, shiftY: number): Model {
  const placement = ROTATIONS[rotation];
  const tables = boxes.map(box =>
    entityUpFaces(box.u0, box.v0, box.dims, box.texture, { tintindex: box.tinted ? 0 : undefined }),
  );
  const elements: Element[] = boxes.map((box, index) => {
    const points = boxCorners(box.from, box.to).map(corner => placement.point(corner, shiftY));
    return { ...bounds(points), faces: remapFaces(tables[index]!, placement.localDir) };
  });
  return {
    texture_size: [64, 64],
    textures: { wood: "entity/banner/banner_base", cloth: "entity/banner/base" },
    elements,
  };
}

export function bannerDefs(): EmojiDef[] {
  const defs: EmojiDef[] = [];
  for (const color of DYE_COLORS) {
    const tints = [DYE_TINTS[color]!];
    defs.push({
      name: `${color}_banner`,
      kind: "model",
      model: bannerModel(STANDING_BOXES, "front", STANDING_SHIFT),
      tints,
    });
    defs.push({
      name: `${color}_banner_left`,
      kind: "model",
      model: bannerModel(STANDING_BOXES, "left", STANDING_SHIFT),
      tints,
    });
    defs.push({
      name: `${color}_banner_right`,
      kind: "model",
      model: bannerModel(STANDING_BOXES, "right", STANDING_SHIFT),
      tints,
    });
    defs.push({
      name: `${color}_wall_banner_front`,
      kind: "model",
      model: bannerModel(WALL_BOXES, "front", WALL_SHIFT),
      tints,
      covers: [`${color}_wall_banner`],
    });
    defs.push({
      name: `${color}_wall_banner_left`,
      kind: "model",
      model: bannerModel(WALL_BOXES, "right", WALL_SHIFT),
      tints,
      covers: [`${color}_wall_banner`],
    });
    defs.push({
      name: `${color}_wall_banner_right`,
      kind: "model",
      model: bannerModel(WALL_BOXES, "left", WALL_SHIFT),
      tints,
      covers: [`${color}_wall_banner`],
    });
  }
  return defs;
}
