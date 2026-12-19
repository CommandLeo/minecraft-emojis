import { describe, expect, test } from "bun:test";

import { buildPrimaryEmojis } from "#emoji/primary";
import type { EmojiDef } from "#emoji/types";

function blockDefs(block: string, names: string[]): EmojiDef[] {
  return names.map(name => ({ name, kind: "block", block }));
}

function pick(block: string, names: string[]): string | undefined {
  return buildPrimaryEmojis([block], blockDefs(block, names)).get(block);
}

describe("primary emoji selection", () => {
  test("the plain block name wins over its views", () => {
    expect(pick("campfire", ["campfire", "campfire_front"])).toBe("campfire");
    expect(pick("cauldron", ["water_cauldron", "cauldron"])).toBe("cauldron");
  });

  test("front is the fallback for directional blocks", () => {
    expect(pick("furnace", ["furnace_left", "furnace_front", "furnace_right"])).toBe("furnace_front");
  });

  test("the observer uses its front smiley", () => {
    expect(pick("observer", ["observer_back", "observer_front", "observer_left"])).toBe("observer_front");
  });

  test("family rules", () => {
    expect(pick("red_bed", ["red_bed_foot", "red_bed_head"])).toBe("red_bed_head");
    expect(pick("oak_fence", ["oak_fence_left", "oak_fence_double"])).toBe("oak_fence_double");
    expect(pick("glass_pane", ["glass_pane", "glass_pane_double"])).toBe("glass_pane_double");
    expect(pick("oak_stairs", ["oak_stairs_bottom_front", "oak_stairs_bottom_left"])).toBe("oak_stairs_bottom_left");
    expect(pick("oak_door", ["oak_door_bottom_front", "oak_door_top_front"])).toBe("oak_door_top_front");
    expect(pick("oak_slab", ["oak_slab_bottom", "oak_slab_top"])).toBe("oak_slab_bottom");
    expect(pick("oak_trapdoor", ["oak_trapdoor_top", "oak_trapdoor_bottom_front"])).toBe("oak_trapdoor_bottom_front");
    expect(pick("copper_bulb", ["copper_bulb_on", "copper_bulb_off"])).toBe("copper_bulb_off");
    expect(pick("powered_rail", ["powered_rail_straight_off", "powered_rail_straight_off_top"])).toBe(
      "powered_rail_straight_off_top",
    );
    expect(pick("rail", ["rail_straight", "rail_straight_top"])).toBe("rail_straight_top");
    expect(pick("composter", ["composter_level1", "composter_empty"])).toBe("composter_empty");
    expect(pick("sweet_berry_bush", ["sweet_berry_bush", "sweet_berry_bush_mature"])).toBe("sweet_berry_bush_mature");
    expect(pick("cocoa", ["cocoa_1_front", "cocoa_2_front"])).toBe("cocoa_2_front");
    expect(pick("candle", ["candle_1", "candle_4"])).toBe("candle_4");
    expect(pick("sunflower", ["sunflower_bottom", "sunflower_top"])).toBe("sunflower_top");
    expect(pick("end_rod", ["end_rod_left", "end_rod_up"])).toBe("end_rod_up");
    expect(pick("beehive", ["beehive", "beehive_full"])).toBe("beehive_full");
    expect(pick("amethyst_cluster", ["amethyst_cluster_left", "amethyst_cluster_up"])).toBe("amethyst_cluster_up");
    expect(pick("ice_crystal", ["ice_crystal_down", "ice_crystal_up"])).toBe("ice_crystal_up");
    expect(pick("iron_chain", ["iron_chain", "iron_chain_horizontal"])).toBe("iron_chain_horizontal");
    expect(pick("hopper", ["hopper_front", "hopper_down"])).toBe("hopper_down");
    expect(pick("attached_pumpkin_stem", ["attached_pumpkin_stem_front", "attached_pumpkin_stem_right"])).toBe(
      "attached_pumpkin_stem_right",
    );
    expect(pick("attached_melon_stem", ["attached_melon_stem_front", "attached_melon_stem_right"])).toBe(
      "attached_melon_stem_right",
    );
    expect(pick("redstone_wire", ["redstone_dust_off", "redstone_dust_on", "redstone_dust_off_top"])).toBe(
      "redstone_dust_off",
    );
    expect(pick("repeater", ["repeater_front", "repeater_1_off_left", "repeater_1_off_right"])).toBe(
      "repeater_1_off_right",
    );
    expect(pick("comparator", ["comparator_compare_off_left", "comparator_compare_off_right"])).toBe(
      "comparator_compare_off_right",
    );
    expect(pick("piston_head", ["piston_head_front", "piston_head_left", "piston_head_right"])).toBe(
      "piston_head_right",
    );
  });

  test("wall torches and tripwire hooks use the left view", () => {
    expect(pick("wall_torch", ["wall_torch_front", "wall_torch_left"])).toBe("wall_torch_left");
    expect(pick("soul_wall_torch", ["soul_wall_torch_front", "soul_wall_torch_left"])).toBe("soul_wall_torch_left");
    expect(pick("copper_wall_torch", ["copper_wall_torch_front", "copper_wall_torch_left"])).toBe(
      "copper_wall_torch_left",
    );
    expect(pick("redstone_wall_torch", ["redstone_torch_wall_front", "redstone_torch_wall_left"])).toBe(
      "redstone_torch_wall_left",
    );
    expect(pick("tripwire_hook", ["tripwire_hook_front", "tripwire_hook_left", "tripwire_hook_right"])).toBe(
      "tripwire_hook_left",
    );
    expect(pick("torch", ["torch", "wall_torch_left"])).toBe("torch");
  });

  test("side-only blocks use the left view", () => {
    expect(pick("skeleton_wall_skull", ["skeleton_wall_skull_left", "skeleton_wall_skull_right"])).toBe(
      "skeleton_wall_skull_left",
    );
    expect(
      pick("skeleton_wall_skull", [
        "skeleton_wall_skull_front",
        "skeleton_wall_skull_left",
        "skeleton_wall_skull_right",
      ]),
    ).toBe("skeleton_wall_skull_left");
  });

  test("wall heads and banners use the left-side mount", () => {
    expect(
      pick("creeper_wall_head", ["creeper_wall_head_front", "creeper_wall_head_left", "creeper_wall_head_right"]),
    ).toBe("creeper_wall_head_left");
    expect(
      pick("white_wall_banner", ["white_wall_banner_front", "white_wall_banner_left", "white_wall_banner_right"]),
    ).toBe("white_wall_banner_left");
  });

  test("covers maps a block to a differently named emoji", () => {
    const map = buildPrimaryEmojis(
      ["water"],
      [{ name: "water_source", kind: "block", block: "flowing_water", covers: ["water"] }],
    );
    expect(map.get("water")).toBe("water_source");
  });

  test("blocks with no emoji are omitted", () => {
    expect(buildPrimaryEmojis(["air"], []).get("air")).toBeUndefined();
  });
});
