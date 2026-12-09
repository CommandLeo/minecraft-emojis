import { describe, expect, test } from "bun:test";

import { generateBlockEmojis, generatedState } from "#emoji/generate";

import { fixturePack } from "../helpers/fixture-pack.ts";

const fixture = fixturePack();

describe("generated block emojis", () => {
  const result = generateBlockEmojis(fixture.resolver);
  const byName = new Map(result.defs.map(def => [def.name, def]));
  const stateOf = (name: string) => {
    const def = byName.get(name);
    return def?.kind === "block" ? def.state : undefined;
  };

  test("generates one definition per renderable block", () => {
    expect(byName.has("test_cube")).toBe(true);
    expect(byName.has("test_slab")).toBe(true);
    expect(byName.has("test_multipart")).toBe(true);
    expect(byName.has("test_empty")).toBe(false);
  });

  test("uses canonical states", () => {
    expect(stateOf("test_slab")).toEqual({ type: "bottom" });
    expect(stateOf("test_multipart")).toEqual({ east: "false" });
    expect(stateOf("test_cube")).toEqual({});
  });

  test("crops use their mature age", () => {
    expect(stateOf("wheat")).toEqual({ age: "7" });
  });

  test("generatedState exposes the same state to inspect", () => {
    const blockstate = fixture.resolver.blockstate("wheat");
    if (!blockstate) throw new Error("fixture has no wheat blockstate");
    expect(generatedState("wheat", blockstate)).toEqual({ age: "7" });
  });

  test("campfires are lit", () => {
    const model = { model: "minecraft:block/campfire" };
    const blockstate = { variants: { "facing=south,lit=false": model, "facing=south,lit=true": model } };
    expect(generatedState("campfire", blockstate)).toEqual({ facing: "south", lit: "true" });
    expect(generatedState("soul_campfire", blockstate)).toEqual({ facing: "south", lit: "true" });
  });

  test("pale moss carpet drops its tall sides", () => {
    const model = { model: "minecraft:block/pale_moss_carpet" };
    const blockstate = {
      multipart: [
        { when: { bottom: "true" }, apply: model },
        { when: { north: "tall" }, apply: model },
      ],
    };
    expect(generatedState("pale_moss_carpet", blockstate).bottom).toBe("true");
  });

  test("marks definitions as south-facing with a top fallback", () => {
    for (const def of result.defs) {
      if (def.kind !== "block") continue;
      expect(def.view).toBe("south");
      expect(def.fallback).toBe(true);
    }
  });

  test("reports blocks without geometry", () => {
    expect(result.skipped.find(skip => skip.block === "test_empty")?.reason).toBe("no block-model geometry");
  });
});
