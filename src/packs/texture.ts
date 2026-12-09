import { decodePng } from "#core/png";

import type { PackStack } from "./package.ts";

export interface Tex {
  w: number;
  h: number;
  /** Straight-alpha RGBA, 4 bytes per pixel. */
  data: Uint8ClampedArray;
  /** True if any pixel has partial alpha; binary-alpha textures render as cutout. */
  translucent: boolean;
}

/**
 * Loads `textures/<ref>.png`. Animated textures (a `.png.mcmeta` with an
 * `animation` section) yield frame 0. Returns null when the texture is missing.
 */
export function loadTexture(stack: PackStack, ref: string, cache: Map<string, Tex | null>): Tex | null {
  if (cache.has(ref)) return cache.get(ref) ?? null;

  let texture: Tex | null = null;
  const buffer = stack.read(`textures/${ref}.png`);
  if (buffer) {
    const png = decodePng(buffer);
    let height = png.height;

    const metaBuffer = stack.read(`textures/${ref}.png.mcmeta`);
    if (metaBuffer) {
      try {
        const animation = (JSON.parse(metaBuffer.toString("utf-8")) as { animation?: { height?: number } }).animation;
        if (animation) {
          // Frames are stacked vertically; frame 0 is the top square.
          height = animation.height ?? png.width;
        }
      } catch {
        // unreadable mcmeta: treat as a static texture
      }
    }

    let translucent = false;
    for (let index = 3; index < png.data.length; index += 4) {
      const alpha = png.data[index] ?? 0;
      if (alpha > 0 && alpha < 255) {
        translucent = true;
        break;
      }
    }

    texture = { w: png.width, h: height, data: png.data, translucent };
  }

  cache.set(ref, texture);
  return texture;
}
