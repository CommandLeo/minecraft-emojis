import { describe, expect, test } from "bun:test";

import { PackStack } from "#packs/package";
import type { Tex } from "#packs/texture";
import { resolveTint } from "#packs/tint";

import { fixturePack } from "../helpers/fixture-pack.ts";

const fixture = fixturePack();

describe("colormap tints", () => {
  test("samples grass temperature and downfall", () => {
    expect(fixture.resolver.tintSource({ type: "minecraft:grass", temperature: 1, downfall: 1 })).toEqual([10, 30, 50]);
    expect(fixture.resolver.tintSource({ type: "minecraft:grass", temperature: 0, downfall: 1 })).toEqual([20, 40, 50]);
  });

  test("falls back to the vanilla colors without a colormap", () => {
    const pack = { name: "empty", path: "/nonexistent", source: "test", base: true, disable: [] };
    const stack = new PackStack([pack]);
    const textures = new Map<string, Tex | null>();
    expect(resolveTint(stack, { type: "minecraft:grass" }, textures)).toEqual([145, 189, 89]);
    expect(resolveTint(stack, { type: "minecraft:foliage" }, textures)).toEqual([119, 171, 47]);
  });

  test("constant tints use the packed color", () => {
    expect(resolveTint(fixture.stack, { type: "minecraft:constant", value: -65536 }, new Map())).toEqual([255, 0, 0]);
  });
});

describe("stem tints", () => {
  test("follow the requested age", () => {
    expect(fixture.resolver.tints("pumpkin_stem", { age: "0" })).toEqual([[0, 255, 0]]);
    expect(fixture.resolver.tints("pumpkin_stem", { age: "7" })).toEqual([[224, 199, 28]]);
  });
});
