import { describe, expect, test } from "bun:test";

import {
  CAMERAS,
  affineMul,
  affinePoint,
  blockMatrix,
  defaultUv,
  elemMatrix,
  matVec,
  quatMatrix,
  rotationXYZ,
  uvCornerOrder,
} from "#render/math";

describe("rotation math", () => {
  test("element y rotation is right-handed", () => {
    const rotated = matVec(elemMatrix("y", 90), [1, 0, 0]);
    expect(rotated.map(value => Math.round(value))).toEqual([0, 0, -1]);
  });

  test("display rotations use JOML's XYZ order", () => {
    const rotated = matVec(rotationXYZ(30, 225, 0), [0, 1, 0]);
    expect(rotated[0]).toBeCloseTo(0, 5);
    expect(rotated[1]).toBeCloseTo(Math.sqrt(3) / 2, 5);
    expect(rotated[2]).toBeCloseTo(0.5, 5);
  });

  test("quaternion rotations match axis rotations", () => {
    const half = Math.SQRT1_2;
    const matrix = quatMatrix([half, 0, 0, half]);
    const rotated = matVec(matrix, [0, 1, 0]);
    expect(rotated.map(value => Math.round(value) + 0)).toEqual([0, 0, 1]);
  });

  test("affine composition applies the child first", () => {
    const parent = { matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1], translation: [1, 0, 0] as [number, number, number] };
    const child = { matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1], translation: [0, 2, 0] as [number, number, number] };
    expect(affinePoint(affineMul(parent, child), [0, 0, 0])).toEqual([1, 2, 0]);
  });

  test("blockstate y rotation is left-handed", () => {
    const rotated = matVec(blockMatrix(0, 90), [1, 0, 0]);
    expect(rotated.map(value => Math.round(value))).toEqual([0, 0, 1]);
  });

  test("rescale keeps the rotated axis length stable", () => {
    const matrix = elemMatrix("y", 45, true);
    const unit = matVec(matrix, [0, 0, 1]);
    expect(Math.max(...unit.map(Math.abs))).toBeCloseTo(1, 5);
  });

  test("identity at zero degrees", () => {
    const rotated = matVec(elemMatrix("x", 0), [1, 2, 3]);
    expect(rotated).toEqual([1, 2, 3]);
  });
});

describe("UV helpers", () => {
  test("texture rotation shifts corners counter-clockwise", () => {
    expect(uvCornerOrder(0)).toEqual([0, 1, 2, 3]);
    expect(uvCornerOrder(90)).toEqual([1, 2, 3, 0]);
    expect(uvCornerOrder(180)).toEqual([2, 3, 0, 1]);
    expect(uvCornerOrder(270)).toEqual([3, 0, 1, 2]);
    expect(uvCornerOrder(-90)).toEqual([3, 0, 1, 2]);
  });

  test("default UVs follow the element bounds", () => {
    expect(defaultUv("south", [0, 0, 0], [16, 16, 16])).toEqual([0, 0, 16, 16]);
    expect(defaultUv("up", [2, 0, 4], [8, 16, 12])).toEqual([2, 4, 8, 12]);
  });

  test("cameras expose a top view", () => {
    expect(CAMERAS.top.toward).toEqual([0, 1, 0]);
    expect(CAMERAS.top.up).toEqual([0, 0, -1]);
  });
});
