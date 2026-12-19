import type { PackSpec } from "#core/config";
import { encodeRgba } from "#core/png";

const REDSTONE_WIRE_BLOCKSTATE = {
  variants: {
    "": { model: "minecraft:block/inline_redstone_dust" },
  },
};

// A 3/16 block high line, 4/16 wide across the block. Fancy Dust's model was
// only 1/16 high, which reads as a 2px sliver at 32px.
const REDSTONE_DUST_MODEL = {
  textures: {
    particle: "block/redstone_dust_dot",
    line: "block/inline_redstone_dust",
  },
  elements: [
    {
      from: [0, 0, 6],
      to: [16, 3, 10],
      shade: false,
      faces: {
        down: { uv: [0, 6, 16, 10], texture: "#line", tintindex: 0 },
        up: { uv: [0, 6, 16, 10], texture: "#line", tintindex: 0 },
        north: { uv: [0, 13, 16, 16], texture: "#line", tintindex: 0 },
        south: { uv: [0, 13, 16, 16], texture: "#line", tintindex: 0 },
        west: { uv: [6, 13, 10, 16], texture: "#line", tintindex: 0 },
        east: { uv: [6, 13, 10, 16], texture: "#line", tintindex: 0 },
      },
    },
  ],
};

function redstoneDustTexture(): Buffer {
  const size = 16;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Same light gray range as vanilla's dust sprites; power tint supplies the color.
      const hash = (x * 31 + y * 17) % 11;
      const value = hash === 0 ? 217 : hash === 1 ? 254 : 235;
      const index = (y * size + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }
  return encodeRgba({ width: size, height: size, data });
}

/**
 * Replaces Fancy Dust with a thicker inline redstone wire model. It comes first
 * so it outranks Redstone Tweaks, which also overrides redstone_wire's blockstate.
 */
export const redstoneDustPack: PackSpec = {
  name: "redstone-dust",
  source: {
    kind: "inline",
    files: {
      "blockstates/redstone_wire.json": JSON.stringify(REDSTONE_WIRE_BLOCKSTATE),
      "models/block/inline_redstone_dust.json": JSON.stringify(REDSTONE_DUST_MODEL),
      "textures/block/inline_redstone_dust.png": redstoneDustTexture(),
    },
    meta: { description: "Built-in inline redstone dust pack" },
  },
};
