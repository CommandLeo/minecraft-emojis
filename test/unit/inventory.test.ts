import { describe, expect, test } from "bun:test";

import { decodePng } from "#core/png";
import type { EmojiDef } from "#emoji/types";
import { buildInventoryIcons, specialDisplay } from "#inventory/icons";
import { renderInventoryIcon } from "#inventory/render";

import { fixturePack } from "../helpers/fixture-pack.ts";

const fixture = fixturePack();
const testCube: EmojiDef = { name: "test_cube", kind: "block", block: "test_cube" };
const context = {
  resolver: fixture.resolver,
  getEmoji: (name: string) => (name === "test_cube" ? testCube : undefined),
};

function build(items?: string[], itemsWithEmoji = new Map<string, string>()) {
  return buildInventoryIcons(fixture.resolver, itemsWithEmoji, { items });
}

function render(item: string, size = 32) {
  const icon = build([item], new Map([["test_special", "test_cube"]])).icons[0];
  if (!icon) throw new Error(`no icon for ${item}`);
  return decodePng(renderInventoryIcon(icon, context, { size, shading: false }).png);
}

function pixel(image: ReturnType<typeof decodePng>, x: number, y: number): [number, number, number, number] {
  const index = (y * image.width + x) * 4;
  return [image.data[index] ?? 0, image.data[index + 1] ?? 0, image.data[index + 2] ?? 0, image.data[index + 3] ?? 0];
}

describe("inventory icons", () => {
  test("classifies flat, 3D and special items", () => {
    const result = build(undefined, new Map([["test_special", "test_cube"]]));
    const kinds = new Map(result.icons.map(icon => [icon.item, icon.kind]));
    expect(kinds.get("test_item")).toBe("sprite");
    expect(kinds.get("test_cube")).toBe("model");
    expect(kinds.get("test_gui_child")).toBe("model");
    expect(kinds.get("test_special")).toBe("special");

    const withoutSpecials = build();
    expect(withoutSpecials.icons.some(icon => icon.item === "test_special")).toBe(false);
    expect(withoutSpecials.skipped.find(skip => skip.item === "test_special")?.reason).toBe(
      "special model has no emoji",
    );
  });

  test("prefers a no-indicator model sibling when the pack provides one", () => {
    const icon = build(["test_dropper"]).icons[0];
    expect(icon?.kind).toBe("model");
    if (icon?.kind !== "model") throw new Error("expected a model icon");
    expect(icon.parts[0]?.ref).toBe("block/test_dropper/no_indicator/regular");
  });

  test("drops the special pose's entity-renderer Z roll", () => {
    const display = {
      rotation: [30, 45, 180] as [number, number, number],
      translation: [0, 2, 0] as [number, number, number],
      scale: [0.55, 0.55, 0.55] as [number, number, number],
    };
    expect(specialDisplay(display).rotation).toEqual([30, 45, 0]);
    expect(specialDisplay(display).translation).toEqual([0, 2, 0]);
    const upright = { ...display, rotation: [30, 45, 0] as [number, number, number] };
    expect(specialDisplay(upright)).toBe(upright);
    const tilted = { ...display, rotation: [15, -25, -5] as [number, number, number] };
    expect(specialDisplay(tilted)).toBe(tilted);
  });

  test("poses blocks with the inherited GUI display", () => {
    const image = render("test_gui_child", 64);
    // Top face, right (north) face and left (east) face keep distinct colors.
    expect(pixel(image, 32, 10)).toEqual([255, 0, 0, 255]);
    expect(pixel(image, 54, 40)).toEqual([0, 255, 0, 255]);
    expect(pixel(image, 10, 40)).toEqual([0, 0, 255, 255]);
  });

  test("a child model renders the same icon as its parent", () => {
    const parent = render("test_gui", 32);
    const child = render("test_gui_child", 32);
    expect(child.data).toEqual(parent.data);
  });

  test("flat items reuse the sprite compositor", () => {
    const image = render("test_item", 32);
    const texture = fixture.texture("item/test_item");
    const index = (16 * 32 + 16) * 4;
    const source = (8 * texture.width + 8) * 4;
    expect(image.data[index + 3]).toBe(texture.data[source + 3]);
    expect(image.data[index]).toBe(texture.data[source]);
    // The transparent source corner stays transparent.
    expect(pixel(image, 0, 0)[3]).toBe(0);
  });

  test("special items render the mapped emoji model in the GUI pose", () => {
    const icon = build(["test_special"], new Map([["test_special", "test_cube"]])).icons[0];
    expect(icon?.kind).toBe("special");
    const image = renderInventoryIcon(icon!, context, { size: 32, shading: false });
    expect(image.view).toBe("gui");
    const decoded = decodePng(image.png);
    expect(decoded.data.some((value, index) => index % 4 === 3 && value > 0)).toBe(true);
  });
});
