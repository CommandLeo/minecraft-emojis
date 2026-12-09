import { describe, expect, test } from "bun:test";

import { decodePng } from "#core/png";
import { renderEmoji } from "#emoji/render";
import type { EmojiDef } from "#emoji/types";

import { fixturePack } from "../helpers/fixture-pack.ts";

const fixture = fixturePack();

function render(block: string, state?: Record<string, string>, size = 16) {
  const def: EmojiDef = { name: block, kind: "block", block, state };
  return decodePng(renderEmoji(def, { resolver: fixture.resolver, getEmoji: () => undefined }, { size }).png);
}

function near(a: number, b: number, tolerance = 0): boolean {
  return Math.abs(a - b) <= tolerance;
}

describe("orthographic projection", () => {
  test("a full cube's south view is its texture, 1:1", () => {
    const image = render("test_cube");
    const texture = fixture.texture("test");
    expect(image.width).toBe(16);
    for (let index = 0; index < texture.data.length; index++) {
      expect(image.data[index]).toBe(texture.data[index]);
    }
  });

  test("constant item tints multiply the face texture", () => {
    const image = render("test_tinted");
    const texture = fixture.texture("test");
    for (let pixel = 0; pixel < 256; pixel++) {
      const index = pixel * 4;
      expect(image.data[index]).toBe(texture.data[index]);
      expect(image.data[index + 1]).toBe(0);
      expect(image.data[index + 2]).toBe(0);
      expect(image.data[index + 3]).toBe(255);
    }
  });

  test("cutout textures keep their transparent holes", () => {
    const image = render("test_cutout");
    const texture = fixture.texture("test_cutout");
    for (let pixel = 0; pixel < 256; pixel++) {
      const index = pixel * 4;
      expect(image.data[index + 3]).toBe(texture.data[index + 3]);
      if ((texture.data[index + 3] ?? 0) > 0) {
        expect(image.data[index]).toBe(texture.data[index]);
      }
    }
  });

  test("translucent textures keep partial alpha", () => {
    const image = render("test_translucent");
    for (let pixel = 0; pixel < 256; pixel++) {
      const index = pixel * 4;
      expect(near(image.data[index] ?? 0, 200, 1)).toBe(true);
      expect(near(image.data[index + 1] ?? 0, 40, 1)).toBe(true);
      expect(near(image.data[index + 2] ?? 0, 40, 1)).toBe(true);
      expect(image.data[index + 3]).toBe(128);
    }
  });

  test("animated textures render frame 0", () => {
    const image = render("test_anim");
    for (let pixel = 0; pixel < 256; pixel++) {
      const index = pixel * 4;
      expect(image.data[index]).toBe(255);
      expect(image.data[index + 1]).toBe(0);
      expect(image.data[index + 2]).toBe(0);
      expect(image.data[index + 3]).toBe(255);
    }
  });

  test("face texture rotation is counter-clockwise", () => {
    const image = render("test_face_rotation");
    const texture = fixture.texture("test");
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const destination = (y * 16 + x) * 4;
        // rotation 90 maps destination (x,y) to source (15-y, x).
        const source = (x * 16 + (15 - y)) * 4;
        for (let channel = 0; channel < 4; channel++) {
          expect(image.data[destination + channel]).toBe(texture.data[source + channel]);
        }
      }
    }
  });

  test("slab states select the right model", () => {
    const bottom = render("test_slab", { type: "bottom" });
    const top = render("test_slab", { type: "top" });
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const alpha = bottom.data[(y * 16 + x) * 4 + 3] ?? 0;
        expect(alpha > 0).toBe(y >= 8);
        const topAlpha = top.data[(y * 16 + x) * 4 + 3] ?? 0;
        expect(topAlpha > 0).toBe(y < 8);
      }
    }
  });

  test("multipart applies only the matching pieces", () => {
    const image = render("test_multipart");
    const alphaAt = (x: number, y: number) => image.data[(y * 16 + x) * 4 + 3] ?? 0;
    // The center post spans x 7..9; the east arm is not part of the canonical state.
    expect(alphaAt(8, 8)).toBeGreaterThan(0);
    expect(alphaAt(12, 5)).toBe(0);
  });
});
