import type { RgbaImage } from "./png.ts";

export function createImage(width: number, height: number): RgbaImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/** Parse `#rgb` or `#rrggbb` into RGB channels. */
export function parseColor(value: string): [number, number, number] {
  const hex = value.replace(/^#/, "");
  const short = hex.length === 3;
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) {
    throw new Error(`invalid color "${value}"; expected #rgb or #rrggbb`);
  }
  const pair = (index: number) => Number.parseInt(short ? hex[index]! + hex[index]! : hex.slice(index, index + 2), 16);
  return [pair(0), pair(short ? 1 : 2), pair(short ? 2 : 4)];
}

/** Rotate a square image by 90 degrees, keeping the existing corner mapping. */
export function rotateImage(image: RgbaImage, angle: "cw" | "ccw"): RgbaImage {
  const { width, height, data } = image;
  if (width !== height) throw new Error("rotateImage expects a square image");
  const out = createImage(width, height);
  const clockwise = angle === "cw";
  const size = width;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const destination = clockwise ? (x * size + (size - 1 - y)) * 4 : ((size - 1 - x) * size + y) * 4;
      const sourceIndex = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        out.data[destination + channel] = data[sourceIndex + channel] ?? 0;
      }
    }
  }
  return out;
}

/** Source-over blend into a destination, clipped to its edges. */
export function blit(destination: RgbaImage, source: RgbaImage, x: number, y: number): void {
  for (let sy = 0; sy < source.height; sy++) {
    const dy = y + sy;
    if (dy < 0 || dy >= destination.height) continue;
    for (let sx = 0; sx < source.width; sx++) {
      const dx = x + sx;
      if (dx < 0 || dx >= destination.width) continue;
      const sourceIndex = (sy * source.width + sx) * 4;
      const alpha = (source.data[sourceIndex + 3] ?? 0) / 255;
      if (alpha === 0) continue;
      const destinationIndex = (dy * destination.width + dx) * 4;
      const destinationAlpha = (destination.data[destinationIndex + 3] ?? 0) / 255;
      const outAlpha = alpha + destinationAlpha * (1 - alpha);
      for (let channel = 0; channel < 3; channel++) {
        const blended =
          (source.data[sourceIndex + channel] ?? 0) * alpha +
          (destination.data[destinationIndex + channel] ?? 0) * destinationAlpha * (1 - alpha);
        destination.data[destinationIndex + channel] = Math.round(blended / outAlpha);
      }
      destination.data[destinationIndex + 3] = Math.round(outAlpha * 255);
    }
  }
}
