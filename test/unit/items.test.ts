import { describe, expect, test } from "bun:test";

import { decodePng } from "#core/png";
import { buildItemEmojis, generateItemEmojis } from "#emoji/items";
import { EmptyRenderError, renderEmoji } from "#emoji/render";
import type { EmojiDef } from "#emoji/types";

import { fixturePack } from "../helpers/fixture-pack.ts";

const fixture = fixturePack();
const context = { resolver: fixture.resolver, getEmoji: () => undefined };

function render(def: EmojiDef, size = 32) {
  return decodePng(renderEmoji(def, context, { size }).png);
}

function sprite(name: string, textures: string[], tints?: Array<[number, number, number] | null>): EmojiDef {
  return { name, kind: "sprite", textures, tints };
}

describe("generated item emojis", () => {
  const result = generateItemEmojis(fixture.resolver, new Set());

  test("uses a flat inventory model as the item emoji", () => {
    expect(result.sprites.get("test_item")).toBe("test_item");
    expect(result.sprites.get("test_layered")).toBe("test_layered");
    expect(result.defs.find(def => def.name === "test_layered")?.textures).toEqual([
      "item/test_item",
      "item/test_overlay",
    ]);
  });

  test("marks potion-tinted layers", () => {
    expect(result.defs.find(def => def.name === "test_potion")?.potionTintLayers).toEqual([0]);
    expect(result.defs.find(def => def.name === "test_layered")?.potionTintLayers).toBeUndefined();
  });

  test("block models and special models are not sprites", () => {
    expect(result.sprites.has("test_cube")).toBe(false);
    expect(result.sprites.has("test_special")).toBe(false);
    expect(result.sprites.has("test_tinted")).toBe(false);
  });

  test("a taken name gets the _item suffix", () => {
    const suffixed = generateItemEmojis(fixture.resolver, new Set(["test_item"]));
    expect(suffixed.sprites.get("test_item")).toBe("test_item_item");
  });

  test("an item with a block form gets _item even when the name is free", () => {
    const blockItem = generateItemEmojis(fixture.resolver, new Set(), new Set(["test_item"]));
    expect(blockItem.sprites.get("test_item")).toBe("test_item_item");
    expect(blockItem.defs.find(def => def.name === "test_item_item")?.covers).toEqual(["test_item"]);
  });

  test("items prefer their sprite over a block primary", () => {
    const emojis = buildItemEmojis(
      ["test_cube", "test_item", "test_special", "test_model"],
      result.sprites,
      new Map([
        ["test_cube", "test_cube"],
        ["test_special", "test_special_block"],
      ]),
      new Set(["test_model"]),
    );
    expect(emojis.get("test_cube")).toBe("test_cube");
    expect(emojis.get("test_item")).toBe("test_item");
    expect(emojis.get("test_special")).toBe("test_special_block");
    expect(emojis.get("test_model")).toBe("test_model");
  });
});

describe("item sprite rendering", () => {
  test("scales the texture nearest-neighbour", () => {
    const image = render(sprite("test_item", ["item/test_item"]));
    const texture = fixture.texture("item/test_item");

    // The transparent source corner stays transparent at (0,0).
    expect(image.data[3]).toBe(0);

    for (const [x, y] of [
      [2, 2],
      [31, 31],
    ] as const) {
      const source = ((y >> 1) * texture.width + (x >> 1)) * 4;
      const destination = (y * image.width + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        expect(image.data[destination + channel]).toBe(texture.data[source + channel]);
      }
    }
  });

  test("composites layers and applies per-layer tints", () => {
    const image = render(sprite("test_layered", ["item/test_item", "item/test_overlay"], [null, [255, 0, 0]]));
    const pixel = (2 * image.width + 2) * 4;
    // Opaque base (16,16,200) under a half-transparent red overlay.
    expect(image.data[pixel]).toBe(136);
    expect(image.data[pixel + 1]).toBe(8);
    expect(image.data[pixel + 2]).toBe(100);
    expect(image.data[pixel + 3]).toBe(255);
  });

  test("a fully transparent sprite is empty", () => {
    expect(() => render(sprite("test_blank", ["item/test_blank"]))).toThrow(EmptyRenderError);
  });

  test("overrides only potion-tinted layers", () => {
    const textures = ["item/test_overlay", "item/test_item"];
    const def: EmojiDef = {
      name: "test_potion",
      kind: "sprite",
      textures,
      tints: [
        [56, 93, 198],
        [255, 0, 0],
      ],
      potionTintLayers: [0],
    };
    const tinted = decodePng(renderEmoji(def, context, { size: 32, tint: "#00ff00" }).png);
    const expected = render(
      sprite("test_potion", textures, [
        [0, 255, 0],
        [255, 0, 0],
      ]),
    );
    expect(tinted.data).toEqual(expected.data);
  });

  test("rejects tints on unsupported sprites and invalid colours", () => {
    const plain = sprite("test_item", ["item/test_item"]);
    expect(() => renderEmoji(plain, context, { size: 32, tint: "#ff0000" })).toThrow("potion-tinted");
    const block: EmojiDef = { name: "test_cube", kind: "block", block: "test_cube" };
    expect(() => renderEmoji(block, context, { size: 32, tint: "#ff0000" })).toThrow("potion-tinted");
    const potion = generateItemEmojis(fixture.resolver, new Set()).defs.find(def => def.name === "test_potion");
    if (!potion) throw new Error("missing test_potion sprite");
    expect(() => renderEmoji(potion, context, { size: 32, tint: "red" })).toThrow("invalid color");
  });
});
