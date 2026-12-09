import { PNG } from "pngjs";

export interface RgbaImage {
  width: number;
  height: number;
  /** Straight-alpha RGBA, 4 bytes per pixel. */
  data: Uint8ClampedArray;
}

export function decodePng(buffer: Buffer): RgbaImage {
  const png = PNG.sync.read(buffer);
  return {
    width: png.width,
    height: png.height,
    data: new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.byteLength),
  };
}

export function encodeRgba(image: RgbaImage): Buffer {
  const png = new PNG({ width: image.width, height: image.height });
  png.data = Buffer.from(image.data);
  return PNG.sync.write(png);
}

/**
 * The projector accumulates premultiplied RGB in Float64. This converts once to
 * the straight-alpha RGBA a PNG expects.
 */
export function premultipliedToRgba(data: Float64Array, width: number, height: number): RgbaImage {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] ?? 0;
    // The original encoder wrote alpha into a Buffer (Uint8Array), which
    // truncates fractional accumulation; keep that for byte-stable output.
    out[i + 3] = Math.trunc(alpha);
    if (alpha <= 0) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
    } else if (alpha >= 255) {
      out[i] = Math.round(data[i] ?? 0);
      out[i + 1] = Math.round(data[i + 1] ?? 0);
      out[i + 2] = Math.round(data[i + 2] ?? 0);
    } else {
      out[i] = Math.min(255, Math.round(((data[i] ?? 0) * 255) / alpha));
      out[i + 1] = Math.min(255, Math.round(((data[i + 1] ?? 0) * 255) / alpha));
      out[i + 2] = Math.min(255, Math.round(((data[i + 2] ?? 0) * 255) / alpha));
    }
  }
  return { width, height, data: out };
}
