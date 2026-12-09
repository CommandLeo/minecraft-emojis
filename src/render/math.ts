import type { Dir, Element, Vec3 } from "#packs/model";

export type View = "south" | "north" | "east" | "west" | "top" | "gui";

export type Mat3 = number[]; // row-major 3x3

/** A 3x3 rotation/scale plus a translation, applied to a column vector. */
export interface Affine {
  matrix: Mat3;
  translation: Vec3;
}

// ---------------------------------------------------------------------------
// Rotation math.
//
// Conventions (derived from the game source + blockstate data, verified against
// in-game appearance):
// - Blockstate x/y rotations are LEFT-handed about the +axis (right-handed by
//   -angle), applied about the block center (8,8,8), x first, then y.
// - Element rotations ("rotation" on an element) are RIGHT-handed about the
//   +axis, about the given origin, optionally rescaled (per-axis scale =
//   1/maxComponent(R*axisUnit), applied in the element's local frame before
//   the rotation: v' = R*(S*v), ported from CuboidRotation.java).
// ---------------------------------------------------------------------------

export function matMul(a: Mat3, b: Mat3): Mat3 {
  const out = Array.from({ length: 9 }, () => 0);
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      for (let k = 0; k < 3; k++) {
        out[row * 3 + column] = (out[row * 3 + column] ?? 0) + (a[row * 3 + k] ?? 0) * (b[k * 3 + column] ?? 0);
      }
    }
  }
  return out;
}

export function matVec(matrix: Mat3, vector: Vec3): Vec3 {
  return [
    (matrix[0] ?? 0) * vector[0] + (matrix[1] ?? 0) * vector[1] + (matrix[2] ?? 0) * vector[2],
    (matrix[3] ?? 0) * vector[0] + (matrix[4] ?? 0) * vector[1] + (matrix[5] ?? 0) * vector[2],
    (matrix[6] ?? 0) * vector[0] + (matrix[7] ?? 0) * vector[1] + (matrix[8] ?? 0) * vector[2],
  ];
}

const DEGREES = Math.PI / 180;

export const IDENTITY_AFFINE: Affine = { matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1], translation: [0, 0, 0] };

export function affinePoint(affine: Affine, point: Vec3): Vec3 {
  const rotated = matVec(affine.matrix, point);
  return [rotated[0] + affine.translation[0], rotated[1] + affine.translation[1], rotated[2] + affine.translation[2]];
}

/** Parent transform composed with a child transform: `parent(child(p))`. */
export function affineMul(parent: Affine, child: Affine): Affine {
  return {
    matrix: matMul(parent.matrix, child.matrix),
    translation: affinePoint(parent, child.translation),
  };
}

export function scaleMatrix(scale: Vec3): Mat3 {
  return [scale[0], 0, 0, 0, scale[1], 0, 0, 0, scale[2]];
}

/** JOML's `Quaternionf.rotationXYZ`: X, then Y, then Z, all right-handed. */
export function rotationXYZ(xDeg: number, yDeg: number, zDeg: number): Mat3 {
  return matMul(elemMatrix("x", xDeg), matMul(elemMatrix("y", yDeg), elemMatrix("z", zDeg)));
}

/** Rotation matrix for a JSON quaternion `[x, y, z, w]`. */
export function quatMatrix(quaternion: readonly number[]): Mat3 {
  const [x = 0, y = 0, z = 0, w = 1] = quaternion;
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y - w * z),
    2 * (x * z + w * y),
    2 * (x * y + w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z - w * x),
    2 * (x * z - w * y),
    2 * (y * z + w * x),
    1 - 2 * (x * x + y * y),
  ];
}

/** Right-handed rotation about a single +axis, with optional vanilla "rescale". */
export function elemMatrix(axis: "x" | "y" | "z", angleDeg: number, rescale?: boolean): Mat3 {
  const angle = angleDeg * DEGREES;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  let matrix: Mat3;
  if (axis === "x") matrix = [1, 0, 0, 0, cosine, -sine, 0, sine, cosine];
  else if (axis === "y") matrix = [cosine, 0, sine, 0, 1, 0, -sine, 0, cosine];
  else matrix = [cosine, -sine, 0, sine, cosine, 0, 0, 0, 1];

  if (rescale) {
    const scale: Vec3 = [1, 1, 1];
    (
      [
        ["x", 0],
        ["y", 1],
        ["z", 2],
      ] as const
    ).forEach(([name, index]) => {
      if (name === axis) return;
      const unit: Vec3 = [0, 0, 0];
      unit[index] = 1;
      const transformed = matVec(matrix, unit);
      const maxComponent = Math.max(Math.abs(transformed[0]), Math.abs(transformed[1]), Math.abs(transformed[2]));
      if (maxComponent > 1e-9) scale[index] = 1 / maxComponent;
    });
    // v' = R * (S * v)
    matrix = [
      (matrix[0] ?? 0) * scale[0],
      (matrix[1] ?? 0) * scale[1],
      (matrix[2] ?? 0) * scale[2],
      (matrix[3] ?? 0) * scale[0],
      (matrix[4] ?? 0) * scale[1],
      (matrix[5] ?? 0) * scale[2],
      (matrix[6] ?? 0) * scale[0],
      (matrix[7] ?? 0) * scale[1],
      (matrix[8] ?? 0) * scale[2],
    ];
  }
  return matrix;
}

/** Blockstate x/y rotation (left-handed, x then y). */
export function blockMatrix(xDeg = 0, yDeg = 0): Mat3 {
  return matMul(leftHanded("y", yDeg), leftHanded("x", xDeg));
}

function leftHanded(axis: "x" | "y" | "z", angle: number): Mat3 {
  return elemMatrix(axis, -angle, false);
}

const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function elementMatrix(element: Element): Mat3 {
  if (!element.rotation?.angle) return IDENTITY;
  return elemMatrix(element.rotation.axis ?? "y", element.rotation.angle, element.rotation.rescale);
}

// ---------------------------------------------------------------------------
// Faces: corner indices into the element's 8 bounding vertices, and default UVs
// (element bounds in texture_size space, matching vanilla's auto-UV).
// Vertex index bits: 1 = x2, 2 = y2, 4 = z2.
// ---------------------------------------------------------------------------

export const FACE_CORNERS: Record<Dir, [number, number, number, number]> = {
  down: [4, 5, 1, 0],
  up: [2, 3, 7, 6],
  north: [3, 2, 0, 1],
  south: [6, 7, 5, 4],
  west: [2, 6, 4, 0],
  east: [7, 3, 1, 5],
};

/** Unit vector for each face direction, in block space. */
export const DIR_VECTORS: Record<Dir, Vec3> = {
  down: [0, -1, 0],
  up: [0, 1, 0],
  north: [0, 0, -1],
  south: [0, 0, 1],
  west: [-1, 0, 0],
  east: [1, 0, 0],
};

export function defaultUv(dir: Dir, from: Vec3, to: Vec3): [number, number, number, number] {
  const [x1, y1, z1] = from;
  const [x2, y2, z2] = to;
  switch (dir) {
    case "down":
      return [x1, 16 - z2, x2, 16 - z1];
    case "up":
      return [x1, z1, x2, z2];
    case "north":
      return [16 - x2, 16 - y2, 16 - x1, 16 - y1];
    case "south":
      return [x1, 16 - y2, x2, 16 - y1];
    case "west":
      return [z1, 16 - y2, z2, 16 - y1];
    case "east":
      return [16 - z2, 16 - y2, 16 - z1, 16 - y1];
  }
}

/**
 * UV corner assignment for a face's texture rotation (0/90/180/270): vanilla
 * rotates the texture counter-clockwise on the face (verified against piston
 * side faces): vertex i reads UV corner (i + rotation/90) % 4.
 */
export function uvCornerOrder(rotation = 0): [number, number, number, number] {
  const shift = ((((rotation || 0) / 90) % 4) + 4) % 4;
  return [0, 1, 2, 3].map(index => (index + shift) % 4) as [number, number, number, number];
}

// ---------------------------------------------------------------------------
// Cameras. `toward` points from the block toward the camera; faces whose
// (world-space) normal has a positive dot with it are visible.
// `right` is screen-right and `up` is screen-up; screen_y grows opposite `up`.
// ---------------------------------------------------------------------------

export const CAMERAS: Record<View, { right: Vec3; up: Vec3; toward: Vec3 }> = {
  south: { right: [1, 0, 0], up: [0, 1, 0], toward: [0, 0, 1] },
  north: { right: [-1, 0, 0], up: [0, 1, 0], toward: [0, 0, -1] },
  east: { right: [0, 0, -1], up: [0, 1, 0], toward: [1, 0, 0] },
  west: { right: [0, 0, 1], up: [0, 1, 0], toward: [-1, 0, 0] },
  // Top-down, with north at the top of the image.
  top: { right: [1, 0, 0], up: [0, 0, -1], toward: [0, 1, 0] },
  // Inventory items are projected from geometry already posed by their
  // display transform, so the camera stays axis-aligned.
  gui: { right: [1, 0, 0], up: [0, 1, 0], toward: [0, 0, 1] },
};

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Minecraft's per-face light factors: up 1.0, down 0.5, north/south 0.8, east/west 0.6. */
export function shadeFactor(normal: Vec3): number {
  const ax = Math.abs(normal[0]);
  const ay = Math.abs(normal[1]);
  const az = Math.abs(normal[2]);
  if (ay >= ax && ay >= az) return normal[1] > 0 ? 1 : 0.5;
  if (az >= ax) return 0.8;
  return 0.6;
}
