import { describe, expect, test } from "bun:test";

import { composeShieldTexture } from "#emoji/banner-patterns";
import { renderEmoji } from "#emoji/render";
import { shieldDefs } from "#emoji/specials/shield";
import type { EmojiDef } from "#emoji/types";
import { buildInventoryIcons, type InventoryIcon } from "#inventory/icons";
import { renderInventoryIcon } from "#inventory/render";
import { PackStack } from "#packs/package";
import { PackResolver } from "#packs/resolver";

import { fixturePack } from "../helpers/fixture-pack.ts";

const fixture = fixturePack();
const def = shieldDefs()[0] as EmojiDef;
const context = {
  resolver: fixture.resolver,
  getEmoji: (name: string) => (name === "shield" ? def : undefined),
};
const pattern = [{ pattern: "test_pattern", color: "blue" as const }];

function pixel(data: Uint8ClampedArray, x: number, y: number): number[] {
  const index = (y * 64 + x) * 4;
  return Array.from(data.slice(index, index + 4));
}

function resolverWithout(path: string): PackResolver {
  const pack = { ...fixture.stack.packs[0]!, disable: [path] };
  return new PackResolver(new PackStack([pack]));
}

describe("shield banner textures", () => {
  test("paints the banner field and patterns over the shield base", () => {
    const texture = composeShieldTexture(fixture.resolver, "red", pattern);
    expect(texture.w).toBe(64);
    expect(texture.h).toBe(64);
    expect(texture.translucent).toBe(false);
    expect(pixel(texture.data, 1, 1)).toEqual([10, 20, 30, 255]);
    expect(pixel(texture.data, 3, 3)).toEqual([176, 46, 38, 255]);
    expect(pixel(texture.data, 6, 6)).toEqual([60, 68, 170, 255]);
  });

  test("reports missing shield base and pattern-base textures", () => {
    expect(() => composeShieldTexture(resolverWithout("textures/entity/shield/shield_base.png"), "red", [])).toThrow(
      "missing shield base texture",
    );
    expect(() => composeShieldTexture(resolverWithout("textures/entity/shield/base.png"), "red", [])).toThrow(
      "missing shield pattern base texture",
    );
  });

  test("rejects unknown shield patterns and wrong sizes", () => {
    expect(() => composeShieldTexture(fixture.resolver, "red", [{ pattern: "missing", color: "blue" }])).toThrow(
      "unknown shield pattern",
    );
    expect(() => composeShieldTexture(fixture.resolver, "red", [{ pattern: "../base", color: "blue" }])).toThrow(
      "invalid shield pattern",
    );
    expect(() => composeShieldTexture(fixture.resolver, "red", [{ pattern: "test_small", color: "blue" }])).toThrow(
      "expected 64x64",
    );
  });
});

describe("shield banner rendering", () => {
  test("dyes the shield field and applies patterns", () => {
    const plain = renderEmoji(def, context, { size: 64 }).png;
    const dyed = renderEmoji(def, context, { size: 64, bannerColor: "black" }).png;
    const patterned = renderEmoji(def, context, { size: 64, bannerColor: "black", bannerPatterns: pattern }).png;
    expect(dyed.equals(plain)).toBe(false);
    expect(patterned.equals(dyed)).toBe(false);
    expect(
      renderEmoji(def, context, { size: 64, bannerPatterns: pattern }).png.equals(
        renderEmoji(def, context, { size: 64, bannerColor: "white", bannerPatterns: pattern }).png,
      ),
    ).toBe(true);
    expect(renderEmoji(def, context, { size: 64, bannerPatterns: [] }).png.equals(plain)).toBe(true);
  });

  test("patterns apply to the inventory shield pose", () => {
    const icon: InventoryIcon = {
      item: "shield",
      kind: "special",
      emoji: "shield",
      display: {
        rotation: [15, -25, -5],
        translation: [2, 3, 0],
        scale: [0.65, 0.65, 0.65],
      },
      light: "front",
    };
    const plain = renderInventoryIcon(icon, context, { size: 64 }).png;
    const patterned = renderInventoryIcon(icon, context, {
      size: 64,
      bannerColor: "black",
      bannerPatterns: pattern,
    }).png;
    expect(patterned.equals(plain)).toBe(false);
  });

  test("rejects banner options on non-banner targets", () => {
    const block: EmojiDef = { name: "test_cube", kind: "block", block: "test_cube" };
    expect(() => renderEmoji(block, context, { size: 32, bannerColor: "red" })).toThrow("bannerPatterns");
    const model = buildInventoryIcons(fixture.resolver, new Map(), { items: ["test_cube"] }).icons[0];
    if (!model) throw new Error("missing test_cube icon");
    expect(() => renderInventoryIcon(model, context, { size: 32, bannerColor: "red" })).toThrow("bannerPatterns");
  });
});
