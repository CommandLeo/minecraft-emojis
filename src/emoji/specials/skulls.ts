import type { EmojiDef } from "#emoji/types";
import type { Dir, Element, FaceDef, Model, Vec3 } from "#packs/model";
import { DIR_VECTORS } from "#render/math";

import { bounds, boxCorners, dirFromVector, entityUpFaces, remapFaces } from "./entity-box.ts";

interface LocalBox {
  from: Vec3;
  to: Vec3;
  u0: number;
  v0: number;
  dims: [number, number, number];
  /** Entity-model mirror flag: flips the texture horizontally per face. */
  mirror?: boolean;
}

interface HeadType {
  name: string;
  texture: string;
  size: [number, number];
  regular: string;
  wall: string;
  /** Uniform part scale and vertical offset, as in the entity model part pose. */
  pose?: { scale: number; offsetY: number };
  boxes: LocalBox[];
}

const HEAD_BOX_UV: [number, number, number] = [8, 8, 8];

const HEADS: HeadType[] = [
  {
    name: "skeleton",
    texture: "entity/skeleton/skeleton",
    size: [64, 32],
    regular: "skeleton_skull",
    wall: "skeleton_wall_skull",
    boxes: [{ from: [-4, -8, -4], to: [4, 0, 4], u0: 0, v0: 0, dims: HEAD_BOX_UV }],
  },
  {
    name: "wither_skeleton",
    texture: "entity/skeleton/wither_skeleton",
    size: [64, 32],
    regular: "wither_skeleton_skull",
    wall: "wither_skeleton_wall_skull",
    boxes: [{ from: [-4, -8, -4], to: [4, 0, 4], u0: 0, v0: 0, dims: HEAD_BOX_UV }],
  },
  {
    name: "zombie",
    texture: "entity/zombie/zombie",
    size: [64, 64],
    regular: "zombie_head",
    wall: "zombie_wall_head",
    boxes: [{ from: [-4, -8, -4], to: [4, 0, 4], u0: 0, v0: 0, dims: HEAD_BOX_UV }],
  },
  {
    name: "creeper",
    texture: "entity/creeper/creeper",
    size: [64, 32],
    regular: "creeper_head",
    wall: "creeper_wall_head",
    boxes: [{ from: [-4, -8, -4], to: [4, 0, 4], u0: 0, v0: 0, dims: HEAD_BOX_UV }],
  },
  {
    name: "dragon",
    texture: "entity/enderdragon/dragon",
    size: [256, 256],
    regular: "dragon_head",
    wall: "dragon_wall_head",
    pose: { scale: 0.75, offsetY: -7.986666 },
    boxes: [
      { from: [-6, -1, -24], to: [6, 4, -8], u0: 176, v0: 44, dims: [12, 5, 16] },
      { from: [-8, -8, -10], to: [8, 8, 6], u0: 112, v0: 30, dims: [16, 16, 16] },
      { from: [-5, -12, -4], to: [-3, -8, 2], u0: 0, v0: 0, dims: [2, 4, 6], mirror: true },
      { from: [-5, -3, -22], to: [-3, -1, -18], u0: 112, v0: 0, dims: [2, 2, 4], mirror: true },
      { from: [3, -12, -4], to: [5, -8, 2], u0: 0, v0: 0, dims: [2, 4, 6] },
      { from: [3, -3, -22], to: [5, -1, -18], u0: 112, v0: 0, dims: [2, 2, 4] },
      // Jaw box [-6,0,-16]..[6,4,0] moved by the child offset (0, 4, -8).
      { from: [-6, 4, -24], to: [6, 8, -8], u0: 176, v0: 65, dims: [12, 4, 16] },
    ],
  },
  {
    name: "piglin",
    texture: "entity/piglin/piglin",
    size: [64, 64],
    regular: "piglin_head",
    wall: "piglin_wall_head",
    boxes: [
      { from: [-5, -8, -4], to: [5, 0, 4], u0: 0, v0: 0, dims: [10, 8, 8] },
      { from: [-2, -4, -5], to: [2, 0, -4], u0: 31, v0: 1, dims: [4, 4, 1] },
      { from: [2, -2, -5], to: [3, 0, -4], u0: 2, v0: 4, dims: [1, 2, 1] },
      { from: [-3, -2, -5], to: [-2, 0, -4], u0: 2, v0: 0, dims: [1, 2, 1] },
      { from: [4.5, -6, -2], to: [5.5, -1, 2], u0: 51, v0: 6, dims: [1, 5, 4] },
      { from: [-5.5, -6, -2], to: [-4.5, -1, 2], u0: 39, v0: 6, dims: [1, 5, 4] },
    ],
  },
  {
    name: "player",
    texture: "entity/player/wide/steve",
    size: [64, 64],
    regular: "player_head",
    wall: "player_wall_head",
    boxes: [{ from: [-4, -8, -4], to: [4, 0, 4], u0: 0, v0: 0, dims: HEAD_BOX_UV }],
  },
];

interface Placement {
  /** Local (entity, y-down) point to world block point. */
  point(point: Vec3): Vec3;
  /** World face direction to the local face direction it came from. */
  localDir(world: Dir): Dir;
  /** Horizontal anchor after fitting: block center or a wall edge. */
  anchorX: "center" | "min" | "max";
  /** Vertical anchor after fitting: block bottom or wall center. */
  anchorY: "ground" | "center";
}

/**
 * Vertical faces keep their world direction; the side strips still flip y for
 * the y-down entity texture. Without this the skull's top samples the bottom
 * UV strip, which is the dark neck opening.
 */
function uprightDir(direction: Vec3): Dir {
  const [x, y, z] = direction;
  return dirFromVector([x, x === 0 && z === 0 ? y : -y, z]);
}

/** Rendered skull placements. Local face is -z, local up is -y. */
const PLACEMENTS = {
  // Ground skull rotated to face the camera (vanilla rotation 8).
  regular: {
    point: ([x, y, z]: Vec3): Vec3 => [8 + x, -y, 8 - z],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return uprightDir([x, y, -z]);
    },
    anchorX: "center",
    anchorY: "ground",
  },
  // Ground skull turned to face west (left) or east (right), seen edge-on.
  regular_left: {
    point: ([x, y, z]: Vec3): Vec3 => [8 + z, -y, 8 + x],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return uprightDir([z, y, x]);
    },
    anchorX: "center",
    anchorY: "ground",
  },
  regular_right: {
    point: ([x, y, z]: Vec3): Vec3 => [8 - z, -y, 8 - x],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return uprightDir([-z, y, -x]);
    },
    anchorX: "center",
    anchorY: "ground",
  },
  // Wall skull on the north wall, facing the camera.
  wall_front: {
    point: ([x, y, z]: Vec3): Vec3 => [8 + x, 4 - y, 4 - z],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return uprightDir([x, y, -z]);
    },
    anchorX: "center",
    anchorY: "center",
  },
  // Wall skull facing east, mounted on the left edge (visual `_left`).
  left: {
    point: ([x, y, z]: Vec3): Vec3 => [4 - z, 4 - y, 8 - x],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return uprightDir([-z, y, -x]);
    },
    anchorX: "min",
    anchorY: "center",
  },
  // Wall skull facing west, mounted on the right edge (visual `_right`).
  right: {
    point: ([x, y, z]: Vec3): Vec3 => [12 + z, 4 - y, 8 + x],
    localDir: (dir: Dir): Dir => {
      const [x, y, z] = DIR_VECTORS[dir];
      return uprightDir([z, y, x]);
    },
    anchorX: "max",
    anchorY: "center",
  },
} satisfies Record<string, Placement>;

type PlacementName = keyof typeof PLACEMENTS;

function localFaces(box: LocalBox, texture: string): Record<Dir, FaceDef> {
  return entityUpFaces(box.u0, box.v0, box.dims, texture, { mirror: box.mirror });
}

function pose(point: Vec3, head: HeadType): Vec3 {
  if (!head.pose) return point;
  const { scale, offsetY } = head.pose;
  return [point[0] * scale, offsetY + point[1] * scale, point[2] * scale];
}

/**
 * Head model in world space. Oversized heads (dragon) are scaled to fit and
 * anchored: ground heads sit on the block bottom, wall heads hug their wall.
 */
function headModel(head: HeadType, placementName: PlacementName): Model {
  const placement = PLACEMENTS[placementName];
  const worldPoints = head.boxes.flatMap(box =>
    boxCorners(box.from, box.to).map(corner => placement.point(pose(corner, head))),
  );
  const box = bounds(worldPoints);
  const [minX, minY] = box.from;
  const [maxX, maxY] = box.to;
  const scale = Math.min(1, 16 / (maxX - minX), 16 / (maxY - minY));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const offsetX =
    placement.anchorX === "center" ? 8 - midX * scale : placement.anchorX === "min" ? -minX * scale : 16 - maxX * scale;
  const offsetY = placement.anchorY === "ground" ? -minY * scale : 8 - midY * scale;

  const fit = ([x, y, z]: Vec3): Vec3 => [x * scale + offsetX, y * scale + offsetY, z];

  const tables = head.boxes.map(part => localFaces(part, "#skin"));
  const elements: Element[] = head.boxes.map((part, index) => {
    const a = fit(placement.point(pose(part.from, head)));
    const b = fit(placement.point(pose(part.to, head)));
    const from: Vec3 = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
    const to: Vec3 = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
    return { from, to, faces: remapFaces(tables[index]!, placement.localDir) };
  });

  return {
    texture_size: head.size,
    textures: { skin: head.texture },
    elements,
  };
}

export function skullDefs(): EmojiDef[] {
  const defs: EmojiDef[] = [];
  for (const head of HEADS) {
    defs.push({ name: head.regular, kind: "model", model: headModel(head, "regular") });
    defs.push({ name: `${head.regular}_left`, kind: "model", model: headModel(head, "regular_left") });
    defs.push({ name: `${head.regular}_right`, kind: "model", model: headModel(head, "regular_right") });
    defs.push({
      name: `${head.wall}_front`,
      kind: "model",
      model: headModel(head, "wall_front"),
      covers: [head.wall],
    });
    defs.push({
      name: `${head.wall}_left`,
      kind: "model",
      model: headModel(head, "left"),
      covers: [head.wall],
    });
    defs.push({
      name: `${head.wall}_right`,
      kind: "model",
      model: headModel(head, "right"),
      covers: [head.wall],
    });
  }
  return defs;
}
