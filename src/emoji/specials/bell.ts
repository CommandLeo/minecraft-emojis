import type { EmojiDef } from "#emoji/types";
import type { Element, Model } from "#packs/model";

import { entityBox } from "./entity-box.ts";

/**
 * Block entities: the native block models only draw the mount, the body comes
 * from BellModel.java (entity space y-up, 32x32 texture): dome texOffs(0,0)
 * 6x7x6 at y 6..13, base texOffs(0,13) 8x2x8 at y 4..6. Mount UVs are doubled
 * into 32-space; the body passes through entityBox natively.
 */
function bellModel(kind: "floor" | "double_wall" | "left" | "right" | "ceiling"): Model {
  const bar = { texture: "#bar" };
  const post = { texture: "#post" };
  const elements: Element[] = [];
  if (kind === "floor") {
    for (const x of [14, 0]) {
      elements.push({
        from: [x, 0, 6],
        to: [x + 2, 16, 10],
        faces: {
          north: { ...post, uv: [0, 2, 4, 32] },
          east: { ...post, uv: [0, 2, 8, 32] },
          south: { ...post, uv: [0, 2, 4, 32] },
          west: { ...post, uv: [0, 2, 8, 32] },
          up: { ...post, uv: [0, 0, 4, 8] },
          down: { ...post, uv: [0, 0, 4, 8] },
        },
      });
    }
  }
  if (kind === "ceiling") {
    // Vanilla block/bell_ceiling: a single bar up to the ceiling.
    elements.push({
      from: [7, 13, 7],
      to: [9, 16, 9],
      faces: {
        north: { ...bar, uv: [7, 2, 9, 5] },
        east: { ...bar, uv: [1, 2, 3, 5] },
        south: { ...bar, uv: [6, 2, 8, 5] },
        west: { ...bar, uv: [4, 2, 6, 5] },
        up: { ...bar, uv: [1, 3, 3, 5], cullface: "up" },
      },
    });
  } else if (kind === "left" || kind === "right") {
    // Vanilla block/bell_wall: bar from x3..16 (right) or its y=180 mirror.
    elements.push({
      from: kind === "left" ? [0, 13, 7] : [3, 13, 7],
      to: kind === "left" ? [13, 15, 9] : [16, 15, 9],
      faces: {
        north: { ...bar, uv: [4, 4, 28, 8] },
        south: { ...bar, uv: [4, 6, 28, 10] },
        east: { ...bar, uv: [10, 8, 14, 12] },
        west: { ...bar, uv: [10, 8, 14, 12] },
        up: { ...bar, uv: [4, 6, 28, 10] },
        down: { ...bar, uv: [4, 6, 28, 10] },
      },
    });
  } else {
    elements.push({
      from: kind === "floor" ? [2, 13, 7] : [0, 13, 7],
      to: kind === "floor" ? [14, 15, 9] : [16, 15, 9],
      faces: {
        north: { ...bar, uv: [4, 4, 28, 8] },
        south: { ...bar, uv: [4, 6, 28, 10] },
        up: { ...bar, uv: [4, 6, 28, 10] },
        down: { ...bar, uv: [4, 6, 28, 10] },
      },
    });
  }
  elements.push(entityBox([5, 6, 5], [11, 13, 11], 0, 0, [6, 7, 6], "#bell"));
  elements.push(entityBox([4, 4, 4], [12, 6, 12], 0, 13, [8, 2, 8], "#bell"));
  return {
    texture_size: [32, 32],
    textures: { bar: "block/dark_oak_planks", post: "block/stone", bell: "entity/bell/bell_body" },
    elements,
  };
}

export function bellDefs(): EmojiDef[] {
  return [
    { name: "bell", kind: "model", model: bellModel("floor") },
    { name: "bell_left", kind: "model", model: bellModel("left") },
    { name: "bell_right", kind: "model", model: bellModel("right") },
    { name: "bell_double_wall", kind: "model", model: bellModel("double_wall") },
    { name: "bell_ceiling", kind: "model", model: bellModel("ceiling") },
  ];
}
