import { describe, expect, test } from "bun:test";

import {
  canonicalState,
  firstVariantState,
  parseState,
  pickModels,
  propertiesOf,
  stateKey,
  type Blockstate,
} from "#packs/blockstate";

describe("blockstate properties", () => {
  test("collects variant and multipart properties", () => {
    const blockstate: Blockstate = {
      variants: { "facing=south,open=false": { model: "a" }, "facing=north,open=true": { model: "b" } },
      multipart: [{ when: { OR: [{ east: "true" }, { west: "true" }] }, apply: { model: "c" } }],
    };
    const properties = propertiesOf(blockstate);
    expect([...(properties.get("facing") ?? [])]).toEqual(["south", "north"]);
    expect([...(properties.get("east") ?? [])]).toEqual(["true"]);
    expect([...(properties.get("west") ?? [])]).toEqual(["true"]);
  });

  test("canonical state uses semantic defaults", () => {
    const blockstate: Blockstate = {
      variants: {
        "facing=north,open=false,powered=false": { model: "a" },
        "facing=south,open=false,powered=false": { model: "b" },
        "facing=south,open=true,powered=true": { model: "c" },
      },
    };
    expect(canonicalState(blockstate)).toEqual({ facing: "south", open: "false", powered: "false" });
  });

  test("connection properties default to none", () => {
    const blockstate: Blockstate = {
      multipart: [{ when: { east: "none|low|tall", north: "none|low|tall" }, apply: { model: "a" } }],
    };
    expect(canonicalState(blockstate)).toEqual({ east: "none", north: "none" });
  });

  test("speleothems prefer the tip segment", () => {
    const blockstate: Blockstate = {
      variants: {
        "thickness=base,vertical_direction=down": { model: "base" },
        "thickness=frustum,vertical_direction=down": { model: "frustum" },
        "thickness=tip,vertical_direction=down": { model: "tip" },
      },
    };
    expect(canonicalState(blockstate)).toEqual({ thickness: "tip", vertical_direction: "down" });
  });

  test("unknown properties fall back to their first value", () => {
    const blockstate: Blockstate = {
      variants: { "custom=b,other=2": { model: "a" }, "custom=a,other=1": { model: "b" } },
    };
    expect(canonicalState(blockstate)).toEqual({ custom: "b", other: "2" });
  });

  test("stateKey sorts properties", () => {
    expect(stateKey({ b: "2", a: "1" })).toBe("a=1,b=2");
  });
});

describe("variant selection", () => {
  const blockstate: Blockstate = {
    variants: {
      "facing=north,open=false": { model: "north" },
      "facing=south,open=false": { model: "south" },
      "facing=south,open=true": { model: "south_open" },
    },
  };

  test("exact variant wins", () => {
    expect(pickModels(blockstate, { facing: "south", open: "true" })).toEqual([
      { model: "south_open", x: undefined, y: undefined },
    ]);
  });

  test("a key with fewer properties matches a fuller state", () => {
    const partial: Blockstate = {
      variants: { "facing=north": { model: "north" } },
    };
    expect(pickModels(partial, { facing: "north", open: "false" })).toEqual([
      { model: "north", x: undefined, y: undefined },
    ]);
  });

  test("rotations are carried through", () => {
    const rotated: Blockstate = {
      variants: { "": { model: "x", x: 90, y: 180 } },
    };
    expect(pickModels(rotated, {})).toEqual([{ model: "x", x: 90, y: 180 }]);
  });

  test("weighted lists use the first entry", () => {
    const weighted: Blockstate = {
      variants: { "": [{ model: "first", weight: 2 }, { model: "second" }] },
    };
    expect(pickModels(weighted, {})[0]?.model).toBe("first");
  });
});

describe("multipart selection", () => {
  test("applies matching parts and marks connection pieces", () => {
    const blockstate: Blockstate = {
      multipart: [
        { apply: { model: "post" } },
        { when: { east: "true" }, apply: { model: "east_arm" } },
        { when: { west: "true" }, apply: { model: "west_arm" } },
      ],
    };
    const picks = pickModels(blockstate, { east: "true", west: "false" });
    expect(picks.map(pick => pick.model)).toEqual(["post", "east_arm"]);
    expect(picks[0]?.connection).toBe(false);
    expect(picks[1]?.connection).toBe(true);
  });

  test("supports OR and AND conditions", () => {
    const blockstate: Blockstate = {
      multipart: [
        { when: { OR: [{ east: "true" }, { west: "true" }] }, apply: { model: "sides" } },
        { when: { AND: [{ north: "true" }, { south: "true" }] }, apply: { model: "ends" } },
      ],
    };
    expect(pickModels(blockstate, { east: "true", west: "false", north: "true", south: "false" })).toEqual([
      { model: "sides", x: undefined, y: undefined, connection: true },
    ]);
    expect(pickModels(blockstate, { east: "false", west: "false", north: "true", south: "true" })).toEqual([
      { model: "ends", x: undefined, y: undefined, connection: true },
    ]);
  });

  test("tolerates RT's stray empty pairs", () => {
    const blockstate: Blockstate = {
      variants: { "bottom=false,,distance=0": { model: "stable" } },
    };
    expect(pickModels(blockstate, { bottom: "false", distance: "0" })[0]?.model).toBe("stable");
  });
});

describe("parseState", () => {
  test("parses k=v pairs", () => {
    expect(parseState("facing=east, open=true")).toEqual({ facing: "east", open: "true" });
  });

  test("ignores malformed pairs", () => {
    expect(parseState("facing=east,bad,=x")).toEqual({ facing: "east" });
  });

  test("empty input", () => {
    expect(parseState(undefined)).toEqual({});
  });

  test("firstVariantState reads the first variant key", () => {
    const blockstate: Blockstate = {
      variants: { "b=2,a=1": { model: "x" }, "c=3": { model: "y" } },
    };
    expect(firstVariantState(blockstate)).toEqual({ b: "2", a: "1" });
    expect(firstVariantState({ multipart: [] })).toBeUndefined();
  });
});
