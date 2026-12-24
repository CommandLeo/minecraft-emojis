import { resolveTextureRef, type Dir, type Element, type Model, type Vec3 } from "#packs/model";
import type { Tex } from "#packs/texture";
import type { Rgb } from "#packs/tint";

import {
  CAMERAS,
  DIR_VECTORS,
  FACE_CORNERS,
  affinePoint,
  blockMatrix,
  defaultUv,
  dot,
  elementMatrix,
  matMul,
  matVec,
  shadeFactor,
  uvCornerOrder,
  type Affine,
  type View,
} from "./math.ts";

export interface Part {
  model: Model;
  x?: number;
  y?: number;
  /** Extra brightness multiplier for this part (depth cue for connection pieces). */
  shade?: number;
  /** Tint applied to every face (fluids and explicit overrides). */
  tint?: Rgb | null;
  /** Item-model tint list, indexed by a face's tintindex. */
  tints?: Array<Rgb | null>;
  /** Inventory transform: block space (0..16) -> camera space. */
  transform?: Affine;
  /** Inventory GUI light: "front" leaves every face at full brightness. */
  light?: "front" | "side";
  /** In-memory textures replacing resolved model texture refs. */
  textureOverrides?: Readonly<Record<string, Tex>>;
}

export interface ProjectionOptions {
  /** Output image edge length in px. Model space is 16 units, so a multiple of 16 is ideal. */
  size: number;
  view: View;
  /** Apply Minecraft's per-face light factors. Default: flat/fullbright. */
  shading?: boolean;
  /** Shrink and center geometry that leaves the canvas (oversized item icons). */
  fit?: boolean;
}

export interface Projection {
  data: Float64Array;
  size: number;
}

export type TextureGetter = (ref: string, tint: Rgb | null) => Tex | null;

interface Quad {
  /** 4 corners: [sx, sy, depth] each, in output pixels. */
  screen: number[][];
  /** 4 texel coords [u, v] matching the corners. */
  uv: number[][];
  tex: Tex;
  shade: number;
  translucent: boolean;
}

function faceTint(part: Part, element: Element, dir: Dir): Rgb | null {
  if (part.tint) return part.tint;
  const index = element.faces?.[dir]?.tintindex;
  if (index === undefined) return null;
  return part.tints?.[index] ?? null;
}

/**
 * Projects model parts onto an RGBA buffer (transparent background) using an
 * orthographic view with a per-pixel z-buffer. Opaque/cutout faces first
 * (z-write), then translucent faces back-to-front (blend, no z-write).
 *
 * The buffer holds premultiplied RGB in Float64 (exact accumulation); the PNG
 * encoder converts to straight alpha once at the end.
 */
export function projectParts(parts: Part[], getTex: TextureGetter, options: ProjectionOptions): Projection {
  const size = options.size;
  const scale = size / 16;
  const camera = CAMERAS[options.view];
  const data = new Float64Array(size * size * 4);
  const depthBuffer = new Float64Array(size * size).fill(-Infinity);

  const opaques: Quad[] = [];
  const translucents: Quad[] = [];

  for (const part of parts) {
    const { model } = part;
    if (!model.elements) continue;
    const blockRotation = blockMatrix(part.x, part.y);
    const textureSize = model.texture_size ?? [16, 16];

    for (const element of model.elements) {
      const matrix = elementMatrix(element);
      const full = matMul(blockRotation, matrix);

      const from = element.from;
      const to = element.to;
      const corners: Vec3[] = [];
      for (let index = 0; index < 8; index++) {
        const point: Vec3 = [index & 1 ? to[0] : from[0], index & 2 ? to[1] : from[1], index & 4 ? to[2] : from[2]];
        const origin = element.rotation?.origin ?? [0, 0, 0];
        const local: Vec3 = [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]];
        const rotated = matVec(matrix, local);
        const block: Vec3 = [rotated[0] + origin[0], rotated[1] + origin[1], rotated[2] + origin[2]];
        if (part.transform) {
          // Blockstate rotations turn about the block center; the display
          // transform does its own centering.
          const centered = matVec(blockRotation, [block[0] - 8, block[1] - 8, block[2] - 8]);
          corners.push(affinePoint(part.transform, [centered[0] + 8, centered[1] + 8, centered[2] + 8]));
        } else {
          corners.push(matVec(blockRotation, [block[0] - 8, block[1] - 8, block[2] - 8]));
        }
      }

      for (const dir of Object.keys(FACE_CORNERS) as Dir[]) {
        const face = element.faces?.[dir];
        if (!face) continue;
        const normal = matVec(full, DIR_VECTORS[dir]);
        // shortcut: culling ignores inverse-transpose scaling; item display and
        // node scales are uniform in practice.
        const viewNormal = part.transform ? matVec(part.transform.matrix, normal) : normal;
        if (dot(viewNormal, camera.toward) <= 1e-9) continue;

        const tint = faceTint(part, element, dir);
        const resolved = resolveTextureRef(model, face.texture);
        const texture = resolved ? (part.textureOverrides?.[resolved] ?? getTex(resolved, tint)) : null;
        if (!texture) continue;

        const indices = FACE_CORNERS[dir];
        const screen = indices.map(cornerIndex => {
          const point = corners[cornerIndex] as Vec3;
          return [
            (dot(point, camera.right) + 8) * scale,
            (8 - dot(point, camera.up)) * scale,
            dot(point, camera.toward),
          ];
        });

        const uv = face.uv ?? defaultUv(dir, from, to);
        const order = uvCornerOrder(face.rotation);
        const uCorners = [uv[0], uv[2], uv[2], uv[0]];
        const vCorners = [uv[1], uv[1], uv[3], uv[3]];
        const su = texture.w / textureSize[0];
        const sv = texture.h / textureSize[1];
        const texels = order.map(corner => [(uCorners[corner] as number) * su, (vCorners[corner] as number) * sv]);

        const quad: Quad = {
          screen,
          uv: texels,
          tex: texture,
          shade:
            (part.shade ?? 1) *
            (options.shading && element.shade !== false && part.light !== "front" ? shadeFactor(normal) : 1),
          translucent: texture.translucent,
        };
        (quad.translucent ? translucents : opaques).push(quad);
      }
    }
  }

  if (options.fit) fitQuads([...opaques, ...translucents], size);

  for (const quad of opaques) rasterQuad(quad, data, depthBuffer, size, false);
  translucents.sort((a, b) => centerDepth(a) - centerDepth(b));
  for (const quad of translucents) rasterQuad(quad, data, depthBuffer, size, true);

  return { data, size };
}

/**
 * Oversized item models (beds, shelves) extend past the 16-unit icon. Shrink
 * and center them so they stay visible; normal icons keep their offset.
 */
function fitQuads(quads: Quad[], size: number): void {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const quad of quads) {
    for (const point of quad.screen) {
      const x = point[0] as number;
      const y = point[1] as number;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return;

  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 0 && height <= 0) return;
  // Keep a one-pixel margin so touching icons are not clipped at the edge.
  const inset = 1;
  const target = size - inset * 2;
  const overflows =
    width > target || height > target || minX < inset || minY < inset || maxX > size - inset || maxY > size - inset;
  if (!overflows) return;

  const scale = Math.min(1, width > 0 ? target / width : 1, height > 0 ? target / height : 1);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  for (const quad of quads) {
    for (const point of quad.screen) {
      point[0] = ((point[0] as number) - centerX) * scale + size / 2;
      point[1] = ((point[1] as number) - centerY) * scale + size / 2;
    }
  }
}

function centerDepth(quad: Quad): number {
  return (
    ((quad.screen[0]?.[2] ?? 0) +
      (quad.screen[1]?.[2] ?? 0) +
      (quad.screen[2]?.[2] ?? 0) +
      (quad.screen[3]?.[2] ?? 0)) /
    4
  );
}

function rasterQuad(quad: Quad, data: Float64Array, depthBuffer: Float64Array, size: number, blend: boolean): void {
  const [p0, p1, , p3] = quad.screen;
  const [t0, t1, , t3] = quad.uv;
  if (!p0 || !p1 || !p3 || !t0 || !t1 || !t3) return;

  const ax = p1[0]! - p0[0]!;
  const ay = p1[1]! - p0[1]!;
  const bx = p3[0]! - p0[0]!;
  const by = p3[1]! - p0[1]!;
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 1e-9) return; // edge-on / degenerate

  const minX = Math.max(0, Math.floor(Math.min(p0[0]!, p1[0]!, p0[0]! + ax + bx, p0[0]! + bx)));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(p0[0]!, p1[0]!, p0[0]! + ax + bx, p0[0]! + bx)));
  const minY = Math.max(0, Math.floor(Math.min(p0[1]!, p1[1]!, p0[1]! + ay + by, p0[1]! + by)));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(p0[1]!, p1[1]!, p0[1]! + ay + by, p0[1]! + by)));

  const { tex, shade } = quad;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      // Solve [a b] * (s,t) = pixel - p0.
      const dx = px + 0.5 - p0[0]!;
      const dy = py + 0.5 - p0[1]!;
      const s = (dx * by - dy * bx) / det;
      const t = (ax * dy - ay * dx) / det;
      if (s < -1e-7 || s > 1 + 1e-7 || t < -1e-7 || t > 1 + 1e-7) continue;

      const tu = t0[0]! + s * (t1[0]! - t0[0]!) + t * (t3[0]! - t0[0]!);
      const tv = t0[1]! + s * (t1[1]! - t0[1]!) + t * (t3[1]! - t0[1]!);
      let ix = Math.floor(tu);
      let iy = Math.floor(tv);
      ix = ix < 0 ? 0 : ix >= tex.w ? tex.w - 1 : ix;
      iy = iy < 0 ? 0 : iy >= tex.h ? tex.h - 1 : iy;

      const texel = (iy * tex.w + ix) * 4;
      const alpha = tex.data[texel + 3] ?? 0;
      if (alpha === 0) continue; // alpha-test before any depth write (cutout holes)

      const depth = p0[2]! + s * (p1[2]! - p0[2]!) + t * (p3[2]! - p0[2]!);
      const index = py * size + px;
      if (depth <= (depthBuffer[index] ?? -Infinity)) continue;
      if (!blend) depthBuffer[index] = depth;

      const dest = index * 4;
      if (!blend || alpha === 255) {
        data[dest] = (tex.data[texel] ?? 0) * shade;
        data[dest + 1] = (tex.data[texel + 1] ?? 0) * shade;
        data[dest + 2] = (tex.data[texel + 2] ?? 0) * shade;
        data[dest + 3] = 255;
      } else {
        // Premultiplied accumulation: data.rgb holds C*A, data.a holds straight alpha.
        const nextAlpha = alpha / 255;
        const inverse = 1 - nextAlpha;
        data[dest] = (tex.data[texel] ?? 0) * shade * nextAlpha + (data[dest] ?? 0) * inverse;
        data[dest + 1] = (tex.data[texel + 1] ?? 0) * shade * nextAlpha + (data[dest + 1] ?? 0) * inverse;
        data[dest + 2] = (tex.data[texel + 2] ?? 0) * shade * nextAlpha + (data[dest + 2] ?? 0) * inverse;
        data[dest + 3] = alpha + (data[dest + 3] ?? 0) * inverse;
      }
    }
  }
}
