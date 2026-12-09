import { describe, expect, test } from "bun:test";

import { familyDefs } from "#emoji/variants/families";

describe("family defs", () => {
  test("double plant tops render from the east", () => {
    const defs = familyDefs(["sunflower", "lilac"]);
    const byName = (name: string) => defs.find(def => def.name === name);
    // The sunflower's flower sits on an east-facing plane; the rest are crosses.
    expect(byName("sunflower_top")?.view).toBe("east");
    expect(byName("lilac_top")?.view).toBe("east");
    expect(byName("sunflower_bottom")?.view).toBeUndefined();
  });
});
