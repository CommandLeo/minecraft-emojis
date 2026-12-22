import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { decodePng } from "#core/png";
import { renderEmoji } from "#emoji/render";
import type { EmojiDef } from "#emoji/types";
import { buildInventoryIcons, specialDisplay } from "#inventory/icons";
import { renderInventoryIcon } from "#inventory/render";
import { PackStack, type PackInfo } from "#packs/package";
import { PackResolver } from "#packs/resolver";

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

  test("ignores unsafe item names and reports unknown ones", () => {
    const unsafe = build(["../../secret"]);
    expect(unsafe.items).toEqual([]);
    expect(unsafe.icons).toEqual([]);
    expect(unsafe.skipped).toEqual([]);
    const unknown = build(["missing_item"]);
    expect(unknown.items).toEqual(["missing_item"]);
    expect(unknown.icons).toEqual([]);
    expect(unknown.skipped).toEqual([{ item: "missing_item", reason: "no item model" }]);
  });

  test("renders an item that exists only in a local directory pack", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "minecraft-emojis-local-pack-"));
    try {
      const write = (relative: string, data: string | Buffer) => {
        const file = path.join(root, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, data);
      };
      write("pack.mcmeta", JSON.stringify({ pack: { pack_format: 88 } }));
      write(
        "assets/minecraft/items/custom_item.json",
        JSON.stringify({ model: { type: "minecraft:model", model: "minecraft:item/custom_item" } }),
      );
      write(
        "assets/minecraft/models/item/custom_item.json",
        JSON.stringify({ parent: "item/generated", textures: { layer0: "minecraft:item/custom_item" } }),
      );
      write(
        "assets/minecraft/textures/item/custom_item.png",
        fs.readFileSync(path.join(fixture.root, "assets/minecraft/textures/item/test_item.png")),
      );
      const local: PackInfo = { name: "custom", path: root, source: "dir", base: false, disable: [] };
      const stack = new PackStack([local, ...fixture.stack.packs]);
      const resolver = new PackResolver(stack);
      const result = buildInventoryIcons(resolver, new Map(), { items: ["custom_item"] });
      expect(result.icons).toMatchObject([{ item: "custom_item", kind: "sprite", textures: ["item/custom_item"] }]);
      expect(result.skipped).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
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

  test("potion-tinted sprites accept a colour override", () => {
    const icon = build(["test_potion"]).icons[0];
    if (!icon || icon.kind !== "sprite") throw new Error("expected a sprite icon");
    expect(icon.potionTintLayers).toEqual([0]);
    const image = renderInventoryIcon(icon, context, { size: 32, shading: false, tint: "#00ff00" });
    const expected = renderEmoji(
      {
        name: "test_potion",
        kind: "sprite",
        textures: icon.textures,
        tints: [[0, 255, 0], icon.tints?.[1] ?? null],
      },
      context,
      { size: 32, shading: false },
    );
    expect(decodePng(image.png).data).toEqual(expected.data.data);
    const plain = build(["test_item"]).icons[0];
    if (!plain) throw new Error("missing test_item icon");
    expect(() => renderInventoryIcon(plain, context, { size: 32, tint: "#00ff00" })).toThrow("potion-tinted");
    const model = build(["test_cube"]).icons[0];
    if (!model) throw new Error("missing test_cube icon");
    expect(() => renderInventoryIcon(model, context, { size: 32, tint: "#00ff00" })).toThrow("potion-tinted");
    const special = build(["test_special"], new Map([["test_special", "test_cube"]])).icons[0];
    if (!special) throw new Error("missing test_special icon");
    expect(() => renderInventoryIcon(special, context, { size: 32, tint: "#00ff00" })).toThrow("potion-tinted");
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
