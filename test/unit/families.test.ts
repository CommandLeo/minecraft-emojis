import { describe, expect, test } from "bun:test";

import { familyDefs, logTopDefs } from "#emoji/variants/families";

import { fixturePack } from "../helpers/fixture-pack.ts";

describe("family defs", () => {
  test("double plant tops render from the east", () => {
    const defs = familyDefs(["sunflower", "lilac"], fixturePack().resolver);
    const byName = (name: string) => defs.find(def => def.name === name);
    // The sunflower's flower sits on an east-facing plane; the rest are crosses.
    expect(byName("sunflower_top")?.view).toBe("east");
    expect(byName("lilac_top")?.view).toBe("east");
    expect(byName("sunflower_bottom")?.view).toBeUndefined();
  });

  test("logs add a top view for the inner end grain", () => {
    const defs = logTopDefs([
      "oak_log",
      "stripped_oak_log",
      "crimson_stem",
      "stripped_crimson_stem",
      "bamboo_block",
      "stripped_bamboo_block",
      "oak_wood",
      "mushroom_stem",
    ]);
    for (const name of [
      "oak_log_top",
      "stripped_oak_log_top",
      "crimson_stem_top",
      "stripped_crimson_stem_top",
      "bamboo_block_top",
      "stripped_bamboo_block_top",
    ]) {
      const def = defs.find(candidate => candidate.name === name);
      expect(def?.kind, name).toBe("block");
      if (def?.kind === "block") {
        expect(def.view).toBe("top");
        expect(def.state).toEqual({ axis: "y" });
      }
    }
    expect(defs.some(def => def.name === "oak_wood_top")).toBe(false);
    expect(defs.some(def => def.name === "mushroom_stem_top")).toBe(false);
  });
});
