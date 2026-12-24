import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { PNG } from "pngjs";

import { decodePng, type RgbaImage } from "#core/png";
import { PackStack, type PackInfo } from "#packs/package";
import { PackResolver } from "#packs/resolver";

type Pixel = (x: number, y: number) => [number, number, number, number];

function makePng(width: number, height: number, pixel: Pixel): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      const [r, g, b, a] = pixel(x, y);
      png.data[index] = r;
      png.data[index + 1] = g;
      png.data[index + 2] = b;
      png.data[index + 3] = a;
    }
  }
  return PNG.sync.write(png);
}

function boxModel(from: number[], to: number[], texture: string, tintindex?: number): object {
  const face = tintindex === undefined ? { texture: "#all" } : { texture: "#all", tintindex };
  return {
    textures: { all: texture },
    elements: [
      {
        from,
        to,
        faces: { down: face, up: face, north: face, south: face, west: face, east: face },
      },
    ],
  };
}

function item(model: string, extra: object = {}): object {
  return { model: { type: "minecraft:model", model: `minecraft:${model}`, ...extra } };
}

function simple(model: string): object {
  return { variants: { "": { model: `minecraft:block/${model}` } } };
}

export interface FixturePack {
  root: string;
  stack: PackStack;
  resolver: PackResolver;
  texture: (name: string) => RgbaImage;
}

let cached: FixturePack | undefined;

/** A tiny generated resource pack covering cubes, slabs, multipart, tints and PNG edge cases. */
export function fixturePack(): FixturePack {
  if (cached) return cached;

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "minecraft-emojis-fixture-"));
  process.once("exit", () => fs.rmSync(root, { recursive: true, force: true }));
  const write = (relative: string, data: string | Buffer) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };
  const json = (relative: string, data: unknown) => write(relative, `${JSON.stringify(data)}\n`);

  json("pack.mcmeta", { pack: { pack_format: 88, description: "test fixture" } });

  const textures: Record<string, Buffer> = {
    "block/test": makePng(16, 16, (x, y) => [x * 16, y * 16, (x + y) * 8, 255]),
    "block/test_translucent": makePng(16, 16, () => [200, 40, 40, 128]),
    "block/test_cutout": makePng(16, 16, (x, y) => [30, 60, 90, (x + y) % 2 === 0 ? 255 : 0]),
    // Solid colors for the inventory orientation test.
    "block/test_red": makePng(16, 16, () => [255, 0, 0, 255]),
    "block/test_green": makePng(16, 16, () => [0, 255, 0, 255]),
    "block/test_blue": makePng(16, 16, () => [0, 0, 255, 255]),
    "block/test_gray": makePng(16, 16, () => [128, 128, 128, 255]),
    // Two frames stacked vertically; frame 0 is red, frame 1 is blue.
    "block/test_anim": makePng(16, 32, (_x, y) => (y < 16 ? [255, 0, 0, 255] : [0, 0, 255, 255])),
    // Flat item sprites: one opaque with a transparent corner, one overlay, one blank.
    "item/test_item": makePng(16, 16, (x, y) => [x * 16, y * 16, 200, x === 0 && y === 0 ? 0 : 255]),
    "item/test_overlay": makePng(16, 16, () => [255, 255, 255, 128]),
    "item/test_blank": makePng(16, 16, () => [0, 0, 0, 0]),
    // 2x2 grass colormap: temperature/downfall pick one of the four pixels.
    "colormap/grass": makePng(2, 2, (x, y) => [x === 0 ? 10 : 20, y === 0 ? 30 : 40, 50, 255]),
    // Banner cloth masks for custom pattern rendering.
    "entity/banner/base": makePng(64, 64, () => [255, 255, 255, 255]),
    "entity/banner/test_pattern": makePng(64, 64, x => (x >= 11 && x <= 21 ? [255, 255, 255, 255] : [0, 0, 0, 0])),
    "entity/banner/test_soft": makePng(64, 64, () => [255, 255, 255, 128]),
    "entity/banner/test_small": makePng(16, 16, () => [255, 255, 255, 255]),
    "entity/shield/shield_base": makePng(64, 64, () => [10, 20, 30, 255]),
    "entity/shield/shield_base_nopattern": makePng(64, 64, () => [40, 50, 60, 255]),
    "entity/shield/base": makePng(64, 64, (x, y) =>
      x >= 2 && x <= 11 && y >= 2 && y <= 21 ? [255, 255, 255, 255] : [0, 0, 0, 0],
    ),
    "entity/shield/test_pattern": makePng(64, 64, (x, y) =>
      x >= 5 && x <= 7 && y >= 5 && y <= 7 ? [255, 255, 255, 255] : [0, 0, 0, 0],
    ),
    "entity/shield/test_small": makePng(16, 16, () => [255, 255, 255, 255]),
  };
  for (const [name, buffer] of Object.entries(textures)) {
    write(`assets/minecraft/textures/${name}.png`, buffer);
  }
  json("assets/minecraft/textures/block/test_anim.png.mcmeta", {
    animation: { frametime: 1 },
  });

  const cubeModel = boxModel([0, 0, 0], [16, 16, 16], "block/test");
  const guiModel = {
    textures: {
      up: "block/test_red",
      north: "block/test_green",
      east: "block/test_blue",
      other: "block/test_gray",
    },
    elements: [
      {
        from: [0, 0, 0],
        to: [16, 16, 16],
        faces: {
          up: { texture: "#up" },
          north: { texture: "#north" },
          east: { texture: "#east" },
          down: { texture: "#other" },
          south: { texture: "#other" },
          west: { texture: "#other" },
        },
      },
    ],
    display: {
      gui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
    },
  };
  const models: Record<string, object> = {
    test_cube: cubeModel,
    test_gui: guiModel,
    // The child inherits both geometry and the GUI display through its parent.
    test_gui_child: { parent: "minecraft:block/test_gui" },
    test_tinted: boxModel([0, 0, 0], [16, 16, 16], "block/test", 0),
    test_translucent: boxModel([0, 0, 0], [16, 16, 16], "block/test_translucent"),
    test_cutout: boxModel([0, 0, 0], [16, 16, 16], "block/test_cutout"),
    test_anim: boxModel([0, 0, 0], [16, 16, 16], "block/test_anim"),
    test_slab_bottom: boxModel([0, 0, 0], [16, 8, 16], "block/test"),
    test_slab_top: boxModel([0, 8, 0], [16, 16, 16], "block/test"),
    test_post: boxModel([7, 0, 7], [9, 16, 9], "block/test"),
    test_arm: boxModel([9, 4, 7], [16, 6, 9], "block/test"),
    "test_dropper/regular": boxModel([0, 0, 0], [16, 16, 16], "block/test"),
    "test_dropper/no_indicator/regular": boxModel([0, 0, 0], [16, 16, 16], "block/test_gray"),
    test_empty: { textures: {}, elements: [] },
    test_face_rotation: {
      textures: { all: "block/test" },
      elements: [
        {
          from: [0, 0, 0],
          to: [16, 16, 16],
          faces: { south: { texture: "#all", rotation: 90 } },
        },
      ],
    },
  };
  for (const [name, model] of Object.entries(models)) {
    json(`assets/minecraft/models/block/${name}.json`, model);
  }

  // Flat item models: `builtin/generated` is not a real file in vanilla either.
  json("assets/minecraft/models/item/generated.json", { parent: "builtin/generated" });
  json("assets/minecraft/models/item/test_item.json", {
    parent: "minecraft:item/generated",
    textures: { layer0: "minecraft:item/test_item" },
  });
  json("assets/minecraft/models/item/test_layered.json", {
    parent: "minecraft:item/generated",
    textures: { layer0: "minecraft:item/test_item", layer1: "minecraft:item/test_overlay" },
  });
  json("assets/minecraft/models/item/test_blank.json", {
    parent: "minecraft:item/generated",
    textures: { layer0: "minecraft:item/test_blank" },
  });
  json("assets/minecraft/models/item/test_potion.json", {
    parent: "minecraft:item/generated",
    textures: { layer0: "minecraft:item/test_overlay", layer1: "minecraft:item/test_item" },
  });

  json("assets/minecraft/items/test_item.json", item("item/test_item"));
  json(
    "assets/minecraft/items/test_layered.json",
    item("item/test_layered", {
      tints: [
        { type: "minecraft:constant", value: -1 },
        { type: "minecraft:constant", value: -65536 },
      ],
    }),
  );
  json("assets/minecraft/items/test_blank.json", item("item/test_blank"));
  json(
    "assets/minecraft/items/test_potion.json",
    item("item/test_potion", {
      tints: [{ type: "minecraft:potion", default: -13083194 }],
    }),
  );
  json("assets/minecraft/items/test_cube.json", item("block/test_cube"));
  json("assets/minecraft/items/test_gui.json", item("block/test_gui"));
  json("assets/minecraft/items/test_gui_child.json", item("block/test_gui_child"));
  json("assets/minecraft/items/test_dropper.json", item("block/test_dropper/regular"));
  json("assets/minecraft/items/test_special.json", { model: { type: "minecraft:special" } });

  const blockstates: Record<string, object> = {
    test_cube: simple("test_cube"),
    test_tinted: simple("test_tinted"),
    test_translucent: simple("test_translucent"),
    test_cutout: simple("test_cutout"),
    test_anim: simple("test_anim"),
    test_empty: simple("test_empty"),
    test_face_rotation: simple("test_face_rotation"),
    test_slab: {
      variants: {
        "type=bottom": { model: "minecraft:block/test_slab_bottom" },
        "type=top": { model: "minecraft:block/test_slab_top" },
      },
    },
    test_multipart: {
      multipart: [
        { apply: { model: "minecraft:block/test_post" } },
        { when: { east: "true" }, apply: { model: "minecraft:block/test_arm" } },
      ],
    },
    wheat: {
      variants: Object.fromEntries(
        Array.from({ length: 8 }, (_, age) => [`age=${age}`, { model: "minecraft:block/test_cube" }]),
      ),
    },
  };
  for (const [name, blockstate] of Object.entries(blockstates)) {
    json(`assets/minecraft/blockstates/${name}.json`, blockstate);
  }

  // Constant red tint, matching Minecraft's item-model tint format.
  json("assets/minecraft/items/test_tinted.json", {
    model: {
      type: "minecraft:model",
      model: "minecraft:block/test_tinted",
      tints: [{ type: "minecraft:constant", value: -65536 }],
    },
  });

  const info: PackInfo = {
    name: "fixture",
    path: root,
    source: "test",
    base: true,
    disable: [],
    version: "test",
  };
  const stack = new PackStack([info]);
  const resolver = new PackResolver(stack);
  const textureCache = new Map<string, RgbaImage>();

  cached = {
    root,
    stack,
    resolver,
    texture: name => {
      const key = name.includes("/") ? name : `block/${name}`;
      if (!textureCache.has(key)) textureCache.set(key, decodePng(textures[key] as Buffer));
      return textureCache.get(key) as RgbaImage;
    },
  };
  return cached;
}
