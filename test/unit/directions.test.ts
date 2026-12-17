import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { directionCandidates, directionVariants } from "#emoji/directions";
import { canonicalState, propertiesOf, type Blockstate } from "#packs/blockstate";
import { PackStack, type PackInfo } from "#packs/package";
import { PackResolver } from "#packs/resolver";

function candidates(block: string, variants: Blockstate["variants"]): ReturnType<typeof directionCandidates> {
  const blockstate: Blockstate = { variants };
  return directionCandidates(block, propertiesOf(blockstate), canonicalState(blockstate));
}

function statesFor(block: string, variants: Blockstate["variants"]): Record<string, Record<string, string>> {
  return Object.fromEntries(candidates(block, variants).map(candidate => [candidate.suffix, candidate.state]));
}

const horizontal = {
  "facing=east": { model: "east" },
  "facing=north": { model: "north" },
  "facing=south": { model: "south" },
  "facing=west": { model: "west" },
} as const;

describe("directional states", () => {
  test("horizontal facings are left, right and front", () => {
    const states = statesFor("oak_shelf", { ...horizontal });
    expect(Object.keys(states)).toEqual(["left", "right", "front"]);
    expect(states.left?.facing).toBe("west");
    expect(states.right?.facing).toBe("east");
    expect(states.front?.facing).toBe("south");
    expect(states.back).toBeUndefined();
  });

  test("vertical facings add up and down", () => {
    const states = statesFor("piston", {
      "facing=down,extended=false": { model: "down" },
      "facing=east,extended=false": { model: "east" },
      "facing=north,extended=false": { model: "north" },
      "facing=south,extended=false": { model: "south" },
      "facing=up,extended=false": { model: "up" },
      "facing=west,extended=false": { model: "west" },
    });
    expect(Object.keys(states)).toEqual(["up", "right", "down", "left", "front"]);
    expect(states.up?.facing).toBe("up");
    expect(states.down?.facing).toBe("down");
  });

  test("face-mounted blocks use top, right, bottom, left and front", () => {
    const variants: Record<string, { model: string }> = {};
    for (const face of ["ceiling", "floor", "wall"]) {
      for (const facing of ["east", "north", "south", "west"]) {
        variants[`face=${face},facing=${facing},powered=false`] = { model: `${face}-${facing}` };
      }
    }
    const states = statesFor("oak_button", variants);
    expect(Object.keys(states)).toEqual(["top", "right", "bottom", "left", "front"]);
    expect(states.top).toMatchObject({ face: "ceiling", facing: "east" });
    expect(states.right).toMatchObject({ face: "wall", facing: "west" });
    expect(states.bottom).toMatchObject({ face: "floor", facing: "east" });
    expect(states.left).toMatchObject({ face: "wall", facing: "east" });
    expect(states.front).toMatchObject({ face: "wall", facing: "south" });
  });

  test("levers add powered on variants for every mount", () => {
    const variants: Record<string, { model: string }> = {};
    for (const face of ["ceiling", "floor", "wall"]) {
      for (const facing of ["east", "north", "south", "west"]) {
        for (const powered of ["false", "true"]) {
          variants[`face=${face},facing=${facing},powered=${powered}`] = { model: `${face}-${facing}-${powered}` };
        }
      }
    }
    const states = statesFor("lever", variants);
    expect(Object.keys(states)).toEqual([
      "top",
      "top_on",
      "right",
      "right_on",
      "bottom",
      "bottom_on",
      "left",
      "left_on",
      "front",
      "front_on",
    ]);
    expect(states.front_on).toMatchObject({ face: "wall", facing: "south", powered: "true" });
    expect(states.right_on).toMatchObject({ face: "wall", facing: "west", powered: "true" });
  });

  test("doors have both halves", () => {
    const states = statesFor("oak_door", {
      "facing=north,half=lower,hinge=left,open=false": { model: "front" },
      "facing=north,half=lower,hinge=left,open=true": { model: "left" },
      "facing=north,half=lower,hinge=right,open=true": { model: "right" },
      "facing=north,half=upper,hinge=left,open=false": { model: "top_front" },
      "facing=north,half=upper,hinge=left,open=true": { model: "top_left" },
      "facing=north,half=upper,hinge=right,open=true": { model: "top_right" },
      "facing=south,half=lower,hinge=left,open=false": { model: "back" },
    });
    expect(Object.keys(states)).toEqual([
      "bottom_left",
      "bottom_right",
      "bottom_front",
      "top_left",
      "top_right",
      "top_front",
    ]);
    expect(states.bottom_front).toMatchObject({ facing: "north", open: "false", half: "lower" });
    expect(states.top_front).toMatchObject({ facing: "north", open: "false", half: "upper" });
    expect(states.bottom_left).toMatchObject({ open: "true", hinge: "left", half: "lower" });
    expect(states.top_right).toMatchObject({ open: "true", hinge: "right", half: "upper" });
  });

  test("stairs are explicit about bottom and top", () => {
    const states = statesFor("oak_stairs", {
      "facing=east,half=bottom,shape=straight": { model: "east" },
      "facing=north,half=bottom,shape=straight": { model: "north" },
      "facing=south,half=bottom,shape=straight": { model: "south" },
      "facing=west,half=bottom,shape=straight": { model: "west" },
      "facing=east,half=top,shape=straight": { model: "east-top" },
      "facing=north,half=top,shape=straight": { model: "north-top" },
      "facing=south,half=top,shape=straight": { model: "south-top" },
      "facing=west,half=top,shape=straight": { model: "west-top" },
    });
    expect(Object.keys(states)).toEqual([
      "bottom_left",
      "top_left",
      "bottom_right",
      "top_right",
      "bottom_front",
      "top_front",
    ]);
    expect(states.bottom_left).toMatchObject({ facing: "west", half: "bottom" });
    expect(states.top_left).toMatchObject({ facing: "west", half: "top" });
    expect(states.bottom_front).toMatchObject({ facing: "south", half: "bottom" });
  });

  test("glazed terracotta keeps only the default rotation", () => {
    expect(Object.keys(statesFor("white_glazed_terracotta", { ...horizontal }))).toEqual([]);
  });

  test("front-only blocks skip side views", () => {
    const gate = statesFor("oak_fence_gate", {
      "facing=east,in_wall=false,open=false": { model: "east" },
      "facing=south,in_wall=false,open=false": { model: "south" },
      "facing=west,in_wall=false,open=false": { model: "west" },
      "facing=north,in_wall=false,open=false": { model: "north" },
    });
    expect(Object.keys(gate)).toEqual(["front"]);
    expect(gate.front?.facing).toBe("south");

    const hangingSign = statesFor("oak_wall_hanging_sign", { ...horizontal });
    expect(Object.keys(hangingSign)).toEqual(["front"]);
    expect(hangingSign.front?.facing).toBe("south");

    const dripleaf = statesFor("big_dripleaf", { ...horizontal });
    expect(Object.keys(dripleaf)).toEqual(["front"]);

    const stem = statesFor("big_dripleaf_stem", { ...horizontal });
    expect(Object.keys(stem)).toEqual(["front"]);
  });

  test("rods skip the end-on front view", () => {
    const vertical: Blockstate["variants"] = {};
    for (const facing of ["down", "east", "north", "south", "up", "west"]) {
      vertical[`facing=${facing}`] = { model: facing };
    }
    expect(Object.keys(statesFor("end_rod", vertical))).toEqual(["up", "right", "down", "left"]);
    expect(Object.keys(statesFor("exposed_lightning_rod", vertical))).toEqual(["up", "right", "down", "left"]);
  });

  test("wall torches mirror their side views", () => {
    for (const block of ["wall_torch", "soul_wall_torch", "copper_wall_torch"]) {
      const states = statesFor(block, { ...horizontal });
      expect(Object.keys(states), block).toEqual(["left", "right", "front"]);
      expect(states.left?.facing, block).toBe("east");
      expect(states.right?.facing, block).toBe("west");
      expect(states.front?.facing, block).toBe("south");
    }
  });

  test("symmetric side textures use side instead of left and right", () => {
    const states = statesFor("beehive", { ...horizontal });
    expect(Object.keys(states)).toEqual(["side", "front"]);
    expect(states.side?.facing).toBe("east");
  });

  test("trapdoors make the open-panel half explicit", () => {
    const states = statesFor("oak_trapdoor", {
      "facing=north,half=bottom,open=false,powered=false": { model: "bottom" },
      "facing=north,half=top,open=false,powered=false": { model: "top" },
      "facing=north,half=bottom,open=true,powered=false": { model: "front" },
      "facing=east,half=bottom,open=true,powered=false": { model: "left" },
      "facing=west,half=bottom,open=true,powered=false": { model: "right" },
    });
    expect(Object.keys(states)).toEqual(["top", "bottom_right", "bottom", "bottom_left", "bottom_front"]);
    expect(states.top).toMatchObject({ half: "top", open: "false" });
    expect(states.bottom_front).toMatchObject({ half: "bottom", open: "true", facing: "north" });
    expect(states.bottom_left).toMatchObject({ open: "true", facing: "east" });
    expect(states.bottom_right).toMatchObject({ open: "true", facing: "west" });
  });

  test("slabs are explicit about bottom and top", () => {
    const states = statesFor("oak_slab", {
      "type=bottom": { model: "bottom" },
      "type=top": { model: "top" },
    });
    expect(Object.keys(states)).toEqual(["bottom", "top"]);
    expect(states.bottom?.type).toBe("bottom");
    expect(states.top?.type).toBe("top");
  });

  test("blocks without directional properties get no variants", () => {
    expect(candidates("stone", { "": { model: "stone" } })).toEqual([]);
  });

  test("missing values are skipped", () => {
    const states = statesFor("half_facing", {
      "facing=north": { model: "north" },
      "facing=south": { model: "south" },
    });
    expect(Object.keys(states)).toEqual(["front"]);
  });
});

describe("direction variants", () => {
  test("a variant whose model is missing fails instead of disappearing", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "minecraft-emojis-directions-"));
    try {
      const write = (relative: string, data: string) => {
        const file = path.join(root, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, data);
      };
      write("pack.mcmeta", "{}");
      write(
        "assets/minecraft/blockstates/test_block.json",
        JSON.stringify({
          variants: Object.fromEntries(
            ["east", "north", "south", "west"].map(facing => [
              `facing=${facing}`,
              { model: "minecraft:block/test_missing" },
            ]),
          ),
        }),
      );

      const pack: PackInfo = { name: "broken", path: root, source: "test", base: true, disable: [] };
      const resolver = new PackResolver(new PackStack([pack]));
      const bases = [{ name: "test_block", kind: "block" as const, block: "test_block" }];
      expect(() => directionVariants(bases, resolver, [])).toThrow(/model not found/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
