import type { Dir, FaceDef, Vec3 } from "#packs/model";
import { DIR_VECTORS } from "#render/math";

const DIRS: Dir[] = ["north", "south", "east", "west", "up", "down"];

export function dirFromVector([x, y, z]: Vec3): Dir {
  return DIRS.find(dir => {
    const [dx, dy, dz] = DIR_VECTORS[dir];
    return dx === x && dy === y && dz === z;
  })!;
}

/** The eight corners of an axis-aligned box. */
export function boxCorners(from: Vec3, to: Vec3): Vec3[] {
  const corners: Vec3[] = [];
  for (let index = 0; index < 8; index++) {
    corners.push([index & 1 ? to[0] : from[0], index & 2 ? to[1] : from[1], index & 4 ? to[2] : from[2]]);
  }
  return corners;
}

/** Axis-aligned bounds of a point cloud. */
export function bounds(points: Vec3[]): { from: Vec3; to: Vec3 } {
  const xs = points.map(point => point[0]);
  const ys = points.map(point => point[1]);
  const zs = points.map(point => point[2]);
  return {
    from: [Math.min(...xs), Math.min(...ys), Math.min(...zs)],
    to: [Math.max(...xs), Math.max(...ys), Math.max(...zs)],
  };
}

/** Re-keys a local face table into world directions. */
export function remapFaces(table: Record<Dir, FaceDef>, localDir: (dir: Dir) => Dir): Partial<Record<Dir, FaceDef>> {
  const faces: Partial<Record<Dir, FaceDef>> = {};
  for (const dir of DIRS) faces[dir] = table[localDir(dir)];
  return faces;
}

export interface EntityUvOptions {
  mirror?: boolean;
  tintindex?: number;
}

/** Local (entity, y-down) direction -> UV rectangle, upright in y-up world space. */
export function entityUpFaces(
  u0: number,
  v0: number,
  dimensions: [number, number, number],
  texture: string,
  options: EntityUvOptions = {},
): Record<Dir, FaceDef> {
  const { mirror = false, tintindex } = options;
  const [dx, dy, dz] = dimensions;
  const u1 = u0 + dz;
  const u2 = u1 + dx;
  const u3 = u2 + dz;
  const u4 = u3 + dx;
  const v1 = v0 + dz;
  const v2 = v1 + dy;
  const face = (l: number, t: number, r: number, b: number): FaceDef => ({
    texture,
    uv: mirror ? [r, t, l, b] : [l, t, r, b],
    ...(tintindex === undefined ? {} : { tintindex }),
  });
  return {
    north: face(u1, v1, u2, v2),
    south: face(u3, v1, u4, v2),
    west: face(u0, v1, u1, v2),
    east: face(u2, v1, u3, v2),
    up: face(u1, v0, u2, v1),
    down: face(u2, v0, u2 + dx, v1),
  };
}

/**
 * Box with ModelPart.Cube UV layout for Y-UP entity models. The cube code packs
 * faces as [down | up] over [west | north | east | south]; side strips sample
 * v-flipped for y-up models (verified against the chest front art: the painted
 * latch recess/seam land where the latch geometry sits).
 */
export function entityBox(
  from: Vec3,
  to: Vec3,
  u0: number,
  v0: number,
  dimensions: [number, number, number],
  texture: string,
  skip: Dir[] = [],
): import("#packs/model").Element {
  const [dx, dy, dz] = dimensions;
  const u1 = u0 + dz;
  const u2 = u1 + dx;
  const u22 = u2 + dx;
  const u3 = u2 + dz;
  const u4 = u3 + dx;
  const v1 = v0 + dz;
  const v2 = v1 + dy;
  const t = { texture };
  const faces: Record<Dir, { texture: string; uv: [number, number, number, number] }> = {
    down: { ...t, uv: [u2, v0, u1, v1] },
    up: { ...t, uv: [u22, v1, u2, v0] },
    west: { ...t, uv: [u0, v2, u1, v1] },
    north: { ...t, uv: [u1, v2, u2, v1] },
    east: { ...t, uv: [u2, v2, u3, v1] },
    south: { ...t, uv: [u3, v2, u4, v1] },
  };
  for (const dir of skip) delete faces[dir];
  return { from, to, faces };
}
