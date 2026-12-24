import { describe, expect, test } from "bun:test";

import type { DyeColor } from "#core/config";
import { composeBannerTexture } from "#emoji/banner-patterns";
import { OMINOUS_BANNER } from "#emoji/banner-presets";
import { renderEmoji } from "#emoji/render";
import { bannerDefs } from "#emoji/specials/banner";
import type { EmojiDef } from "#emoji/types";
import { buildInventoryIcons, type InventoryIcon } from "#inventory/icons";
import { renderInventoryIcon } from "#inventory/render";

import { fixturePack } from "../helpers/fixture-pack.ts";

const fixture = fixturePack();
const defs = bannerDefs();
const context = {
  resolver: fixture.resolver,
  getEmoji: (name: string) => defs.find(def => def.name === name),
};

function pixel(data: Uint8ClampedArray, x: number, y: number, width = 64): number[] {
  const index = (y * width + x) * 4;
  return Array.from(data.slice(index, index + 4));
}

describe("banner pattern textures", () => {
  test("tints the base cloth with the base dye colour", () => {
    const texture = composeBannerTexture(fixture.resolver, "red", []);
    expect(texture.w).toBe(64);
    expect(texture.h).toBe(64);
    expect(texture.translucent).toBe(false);
    expect(pixel(texture.data, 10, 10)).toEqual([176, 46, 38, 255]);
  });

  test("paints pattern layers in order and keeps other pixels", () => {
    const blue = composeBannerTexture(fixture.resolver, "red", [{ pattern: "test_pattern", color: "blue" }]);
    expect(pixel(blue.data, 5, 10)).toEqual([176, 46, 38, 255]);
    expect(pixel(blue.data, 15, 10)).toEqual([60, 68, 170, 255]);

    const green = composeBannerTexture(fixture.resolver, "red", [
      { pattern: "test_pattern", color: "blue" },
      { pattern: "test_pattern", color: "green" },
    ]);
    expect(pixel(green.data, 15, 10)).toEqual([94, 124, 22, 255]);
  });

  test("blends partial pattern alpha into the cloth", () => {
    const texture = composeBannerTexture(fixture.resolver, "red", [{ pattern: "test_soft", color: "blue" }]);
    expect(texture.translucent).toBe(false);
    const alpha = 128 / 255;
    const expected = [60, 68, 170].map((value, channel) =>
      Math.round(value * alpha + ([176, 46, 38][channel] as number) * (1 - alpha)),
    );
    expect(pixel(texture.data, 10, 10)).toEqual([...expected, 255]);
  });

  test("rejects unknown patterns, wrong sizes and invalid dye colours", () => {
    expect(() => composeBannerTexture(fixture.resolver, "red", [{ pattern: "missing", color: "blue" }])).toThrow(
      "unknown banner pattern",
    );
    expect(() => composeBannerTexture(fixture.resolver, "red", [{ pattern: "../base", color: "blue" }])).toThrow(
      "invalid banner pattern",
    );
    expect(() => composeBannerTexture(fixture.resolver, "red", [{ pattern: "test_small", color: "blue" }])).toThrow(
      "expected 64x64",
    );
    expect(() => composeBannerTexture(fixture.resolver, "purple" as DyeColor, [])).not.toThrow();
    expect(() => composeBannerTexture(fixture.resolver, "teal" as DyeColor, [])).toThrow("unknown dye colour");
    expect(() =>
      composeBannerTexture(fixture.resolver, "red", [{ pattern: "test_pattern", color: "teal" as DyeColor }]),
    ).toThrow("unknown dye colour");
  });
});

describe("banner pattern rendering", () => {
  test("patterns apply to every banner view", () => {
    const patterns = [{ pattern: "test_pattern", color: "blue" as const }];
    for (const name of [
      "white_banner",
      "white_banner_left",
      "white_banner_right",
      "white_wall_banner_front",
      "white_wall_banner_left",
      "white_wall_banner_right",
    ]) {
      const def = defs.find(candidate => candidate.name === name);
      if (!def) throw new Error(`missing ${name}`);
      const plain = renderEmoji(def, context, { size: 32 }).png;
      const patterned = renderEmoji(def, context, { size: 32, bannerPatterns: patterns }).png;
      // Edge-on left/right views only show the one-pixel side of the cloth.
      if (name.endsWith("_front") || (!name.endsWith("_left") && !name.endsWith("_right"))) {
        expect(patterned.equals(plain), name).toBe(false);
      }
    }
  });

  test("the ominous preset uses the vanilla base and ordered layers", () => {
    expect(OMINOUS_BANNER).toEqual({
      base: "white",
      patterns: [
        { pattern: "rhombus", color: "cyan" },
        { pattern: "stripe_bottom", color: "light_gray" },
        { pattern: "stripe_center", color: "gray" },
        { pattern: "border", color: "light_gray" },
        { pattern: "stripe_middle", color: "black" },
        { pattern: "half_horizontal", color: "light_gray" },
        { pattern: "circle", color: "light_gray" },
        { pattern: "border", color: "black" },
      ],
    });
  });

  test("bannerColor overrides the banner definition base colour", () => {
    const white = defs.find(candidate => candidate.name === "white_banner");
    const red = defs.find(candidate => candidate.name === "red_banner");
    if (!white || !red) throw new Error("missing banner definitions");
    const patterns = [{ pattern: "test_pattern", color: "blue" as const }];
    expect(renderEmoji(white, context, { size: 32, bannerColor: "red" }).png).toEqual(
      renderEmoji(red, context, { size: 32 }).png,
    );
    expect(renderEmoji(white, context, { size: 32, bannerColor: "red", bannerPatterns: patterns }).png).toEqual(
      renderEmoji(red, context, { size: 32, bannerPatterns: patterns }).png,
    );
  });

  test("patterns apply to the inventory banner pose", () => {
    const icon: InventoryIcon = {
      item: "white_banner",
      kind: "special",
      emoji: "white_banner",
      display: {
        rotation: [30, 20, 0],
        translation: [0, -3.25, 0],
        scale: [0.5325, 0.5325, 0.5325],
      },
      light: "front",
    };
    const plain = renderInventoryIcon(icon, context, { size: 64 }).png;
    const patterned = renderInventoryIcon(icon, context, {
      size: 64,
      bannerPatterns: [{ pattern: "test_pattern", color: "blue" }],
    }).png;
    expect(patterned.equals(plain)).toBe(false);
  });

  test("rejects bannerPatterns on non-banner emojis and icons", () => {
    const block: EmojiDef = { name: "test_cube", kind: "block", block: "test_cube" };
    expect(() => renderEmoji(block, context, { size: 32, bannerPatterns: [] })).toThrow("bannerPatterns");
    const model = buildInventoryIcons(fixture.resolver, new Map(), { items: ["test_cube"] }).icons[0];
    if (!model) throw new Error("missing test_cube icon");
    expect(() => renderInventoryIcon(model, context, { size: 32, bannerPatterns: [] })).toThrow("bannerPatterns");
  });
});
