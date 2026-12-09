import { describe, expect, test } from "bun:test";

import { blit, createImage, parseColor, rotateImage } from "#core/image";
import type { RgbaImage } from "#core/png";

function image(width: number, height: number, colors: number[][]): RgbaImage {
  const result = createImage(width, height);
  colors.forEach((color, index) => {
    for (let channel = 0; channel < 4; channel++) {
      result.data[index * 4 + channel] = color[channel] ?? 0;
    }
  });
  return result;
}

function pixel(source: RgbaImage, x: number, y: number): number[] {
  const index = (y * source.width + x) * 4;
  return Array.from({ length: 4 }, (_, channel) => source.data[index + channel] ?? 0);
}

const red = [255, 0, 0, 255];
const green = [0, 255, 0, 255];
const blue = [0, 0, 255, 255];
const white = [255, 255, 255, 255];

describe("image helpers", () => {
  test("createImage allocates a zeroed RGBA buffer", () => {
    const created = createImage(3, 2);
    expect(created.width).toBe(3);
    expect(created.height).toBe(2);
    expect(created.data).toHaveLength(24);
    expect(created.data.every(value => value === 0)).toBe(true);
  });

  test("rotateImage maps corners clockwise and counterclockwise", () => {
    const source = image(2, 2, [red, green, blue, white]);

    const cw = rotateImage(source, "cw");
    expect(pixel(cw, 0, 0)).toEqual(blue);
    expect(pixel(cw, 1, 0)).toEqual(red);
    expect(pixel(cw, 0, 1)).toEqual(white);
    expect(pixel(cw, 1, 1)).toEqual(green);

    const ccw = rotateImage(source, "ccw");
    expect(pixel(ccw, 0, 0)).toEqual(green);
    expect(pixel(ccw, 1, 0)).toEqual(white);
    expect(pixel(ccw, 0, 1)).toEqual(red);
    expect(pixel(ccw, 1, 1)).toEqual(blue);

    expect(() => rotateImage(createImage(2, 1), "cw")).toThrow();
  });

  test("blit composites with straight alpha", () => {
    const destination = image(
      2,
      2,
      Array.from({ length: 4 }, () => [100, 100, 100, 255]),
    );
    blit(destination, image(1, 1, [[200, 0, 0, 128]]), 1, 1);
    expect(pixel(destination, 1, 1)).toEqual([150, 50, 50, 255]);

    blit(destination, image(1, 1, [[1, 2, 3, 0]]), 0, 0);
    expect(pixel(destination, 0, 0)).toEqual([100, 100, 100, 255]);

    blit(destination, image(1, 1, [[1, 2, 3, 255]]), 0, 0);
    expect(pixel(destination, 0, 0)).toEqual([1, 2, 3, 255]);
  });

  test("parseColor reads short and long hex", () => {
    expect(parseColor("#123456")).toEqual([0x12, 0x34, 0x56]);
    expect(parseColor("123456")).toEqual([0x12, 0x34, 0x56]);
    expect(parseColor("#abc")).toEqual([0xaa, 0xbb, 0xcc]);
    expect(() => parseColor("#12345")).toThrow();
    expect(() => parseColor("#gggggg")).toThrow();
  });

  test("blit keeps alpha over a transparent destination", () => {
    const destination = createImage(1, 1);
    blit(destination, image(1, 1, [[200, 0, 0, 128]]), 0, 0);
    const [r, g, b, a] = pixel(destination, 0, 0) as number[];
    expect([r, g, b]).toEqual([200, 0, 0]);
    expect(a).toBe(128);
  });

  test("blit clips at the destination edges", () => {
    const destination = image(
      2,
      2,
      Array.from({ length: 4 }, () => [100, 100, 100, 255]),
    );
    blit(
      destination,
      image(
        2,
        2,
        Array.from({ length: 4 }, () => red),
      ),
      1,
      1,
    );
    expect(pixel(destination, 0, 0)).toEqual([100, 100, 100, 255]);
    expect(pixel(destination, 1, 1)).toEqual(red);

    blit(
      destination,
      image(
        2,
        2,
        Array.from({ length: 4 }, () => green),
      ),
      -1,
      -1,
    );
    expect(pixel(destination, 0, 0)).toEqual(green);
  });
});
