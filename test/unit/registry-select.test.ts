import { describe, expect, test } from "bun:test";

import { selectDefs } from "#commands/shared";
import { EmojiRegistry } from "#emoji/registry";
import type { EmojiDef } from "#emoji/types";

const block = (name: string): EmojiDef => ({ name, kind: "block", block: name });
const sprite = (name: string): EmojiDef => ({ name, kind: "sprite", textures: [] });

const registry = new EmojiRegistry(
  [block("oak"), block("stone"), sprite("apple"), sprite("acacia_sapling_item")],
  [],
  new Map([
    ["oak", "oak"],
    ["stone", "stone"],
  ]),
  new Map([
    ["apple", "apple"],
    ["oak_item", "oak"],
    ["acacia_sapling", "acacia_sapling_item"],
    ["apple_variant", "apple"],
  ]),
);

describe("registry selection", () => {
  test("primary alone keeps only block emojis", () => {
    expect(registry.select({ primary: true }).map(def => def.name)).toEqual(["oak", "stone"]);
  });

  test("items adds item-only sprites without duplicates", () => {
    const selected = registry.select({ primary: true, items: true });
    expect(selected.map(def => def.name)).toEqual(["oak", "stone", "apple", "acacia_sapling_item"]);
    expect(new Set(selected.map(def => def.name)).size).toBe(selected.length);
    expect(registry.itemDefs().map(def => def.name)).toEqual(["apple", "oak", "acacia_sapling_item"]);
  });
});

describe("named selection", () => {
  test("named emojis honor only and exclude filters", () => {
    expect(selectDefs(registry, ["oak", "stone"], { exclude: "oak" }).defs.map(def => def.name)).toEqual(["stone"]);
    expect(selectDefs(registry, ["oak"], { only: "stone" }).defs).toEqual([]);
    expect(selectDefs(registry, ["oak", "missing"], {}).missing).toEqual(["missing"]);
  });
});
