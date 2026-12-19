import { COPPER_VARIANTS } from "#core/config";
import { isRailBlock } from "#emoji/policy";
import type { EmojiDef } from "#emoji/types";

import { facing, railDef } from "./shared.ts";

export function redstoneDefs(blocks: readonly string[]): EmojiDef[] {
  const defs: EmojiDef[] = [];

  // --- lamps ----------------------------------------------------------------
  // The unlit lamp is the canonical state; only the lit state is extra.
  defs.push({
    name: "redstone_lamp_on",
    kind: "block",
    block: "redstone_lamp",
    state: { lit: "true" },
  });

  // --- observer -------------------------------------------------------------
  // front = the block's face toward the camera; up/down are viewed from the
  // east so the rotated side texture reads correctly. The side arrows point
  // opposite `facing`, so horizontal and vertical side names follow the arrow.
  const observerViews = [
    ["front", "south", "south"],
    ["back", "north", "south"],
    ["up", "down", "east"],
    ["down", "up", "east"],
    ["left", "east", "south"],
    ["right", "west", "south"],
  ] as const;
  for (const [name, direction, view] of observerViews) {
    defs.push({
      name: `observer_${name}`,
      kind: "block",
      block: "observer",
      view,
      state: { facing: direction, powered: "false" },
    });
  }

  // --- pistons --------------------------------------------------------------
  // The side texture's front strip renders on the opposite edge from `facing`,
  // so the unextended side emojis name the side where the platform appears.
  for (const piston of ["piston", "sticky_piston"] as const) {
    defs.push(facing(`${piston}_front`, piston, "south", { extended: "false" }));
    defs.push(facing(`${piston}_up`, piston, "up", { extended: "false" }));
    defs.push(facing(`${piston}_left`, piston, "east", { extended: "false" }));
    defs.push(facing(`${piston}_right`, piston, "west", { extended: "false" }));
    defs.push(facing(`${piston}_down`, piston, "down", { extended: "false" }));
  }

  // --- command blocks -------------------------------------------------------
  // The side texture points opposite `facing`, so horizontal side names follow
  // the visible pattern.
  for (const block of ["command_block", "repeating_command_block", "chain_command_block"] as const) {
    if (!blocks.includes(block)) continue;
    defs.push(facing(`${block}_front`, block, "south", { conditional: "false" }));
    defs.push(facing(`${block}_up`, block, "up", { conditional: "false" }));
    defs.push(facing(`${block}_left`, block, "east", { conditional: "false" }));
    defs.push(facing(`${block}_right`, block, "west", { conditional: "false" }));
    defs.push(facing(`${block}_down`, block, "down", { conditional: "false" }));
  }

  // --- dropper & dispenser --------------------------------------------------
  // no_indicator/ = RT's indicator-free models; regular horizontally, vertical up/down.
  const dropperViews = [
    ["front", "south", "regular"],
    ["left", "west", "regular"],
    ["right", "east", "regular"],
    ["up", "up", "vertical"],
    ["down", "down", "vertical"],
  ] as const;
  for (const block of ["dropper", "dispenser"] as const) {
    for (const [name, direction, model] of dropperViews) {
      defs.push(
        facing(
          `${block}_${name}`,
          block,
          direction,
          { triggered: "false" },
          {
            modelRef: `block/${block}/no_indicator/${model}`,
          },
        ),
      );
    }
  }

  // --- repeaters & comparators ---------------------------------------------
  // Diode facing = the input side; facing=east renders the output screen-left.
  // The front view is authored here too, so it is not pushed to the generated group.
  defs.push(facing("repeater_front", "repeater", "south", { delay: "1", locked: "false", powered: "false" }));
  for (let delay = 1; delay <= 4; delay++) {
    for (const powered of ["off", "on"] as const) {
      for (const side of ["left", "right"] as const) {
        defs.push({
          name: `repeater_${delay}_${powered}_${side}`,
          kind: "block",
          block: "repeater",
          state: {
            delay: String(delay),
            facing: side === "left" ? "east" : "west",
            locked: "false",
            powered: powered === "on" ? "true" : "false",
          },
        });
      }
    }
  }

  defs.push(facing("comparator_front", "comparator", "south", { mode: "compare", powered: "false" }));
  for (const mode of ["compare", "subtract"] as const) {
    for (const powered of ["off", "on"] as const) {
      for (const side of ["left", "right"] as const) {
        defs.push({
          name: `comparator_${mode}_${powered}_${side}`,
          kind: "block",
          block: "comparator",
          state: {
            mode,
            facing: side === "left" ? "east" : "west",
            powered: powered === "on" ? "true" : "false",
          },
        });
      }
    }
  }

  // --- rails ----------------------------------------------------------------
  // `shape` picks the blockstate variant; `raised` the matching model suffix.
  const railShapes = [
    ["straight", "north_south", ""],
    ["ascending_right", "ascending_north", "_raised_ne"],
    ["ascending_left", "ascending_south", "_raised_sw"],
  ] as const;

  for (const [name, shape] of railShapes) defs.push(railDef(`rail_${name}`, "rail", shape));

  // Detector rail models are not reachable from the blockstate alone.
  for (const powered of ["off", "on"] as const) {
    const suffix = powered === "on" ? "_on" : "";
    for (const [name, shape, raised] of railShapes) {
      defs.push(
        railDef(
          `detector_rail_${name}_${powered}`,
          "detector_rail",
          shape,
          powered,
          `block/detector_rail${suffix}${raised}`,
        ),
      );
    }
  }
  for (const rail of ["powered_rail", "activator_rail"] as const) {
    for (const powered of ["off", "on"] as const) {
      for (const [name, shape] of railShapes) {
        defs.push(railDef(`${rail}_${name}_${powered}`, rail, shape, powered));
      }
    }
  }

  // Top views of straight rails only: an ascending rail looks the same from above.
  const straightRails = defs.filter(
    (def): def is Extract<EmojiDef, { kind: "block" }> =>
      def.kind === "block" && isRailBlock(def.block) && def.name.includes("_straight"),
  );
  for (const def of straightRails) {
    defs.push({ ...def, name: `${def.name}_top`, view: "top" });
  }

  // --- hopper ---------------------------------------------------------------
  const hopperViews = [
    ["down", "down", "down"],
    ["front", "south", "side"],
    ["left", "west", "side"],
    ["right", "east", "side"],
  ] as const;
  for (const [name, direction, model] of hopperViews) {
    defs.push({
      name: `hopper_${name}`,
      kind: "block",
      block: "hopper",
      state: { facing: direction, enabled: "true" },
      modelRef: `block/hopper/no_indicator/${model}`,
    });
  }

  // --- redstone torches -----------------------------------------------------
  defs.push({
    name: "redstone_torch_floor",
    kind: "block",
    block: "redstone_torch",
    state: { lit: "true" },
  });
  defs.push({
    name: "redstone_torch_floor_off",
    kind: "block",
    block: "redstone_torch",
    state: { lit: "false" },
  });
  for (const [side, direction] of [
    ["left", "east"],
    ["right", "west"],
    ["front", "south"],
  ] as const) {
    for (const lit of ["true", "false"] as const) {
      const suffix = lit === "true" ? "" : "_off";
      defs.push(facing(`redstone_torch_wall_${side}${suffix}`, "redstone_wall_torch", direction, { lit }));
    }
  }

  // --- copper bulb ----------------------------------------------------------
  // The unlit state is named `_off` for every oxidation/waxed variant; the
  // plain block name would otherwise stand for "off" silently.
  for (const variant of COPPER_VARIANTS) {
    const block = `${variant.prefix}copper_bulb`;
    if (!blocks.includes(block)) continue;
    defs.push({
      name: `${block}_off`,
      kind: "block",
      block,
      state: { lit: "false", powered: "false" },
    });
  }
  defs.push({
    name: "copper_bulb_on",
    kind: "block",
    block: "copper_bulb",
    state: { lit: "true", powered: "true" },
  });

  // --- crafter --------------------------------------------------------------
  const orientations = [
    ["crafter_front", "south_up"],
    ["crafter_left_up", "west_up"],
    ["crafter_right_up", "east_up"],
    ["crafter_up_left", "up_west"],
    ["crafter_up_right", "up_east"],
  ] as const;
  for (const [name, orientation] of orientations) {
    defs.push({
      name,
      kind: "block",
      block: "crafter",
      state: { crafting: "false", orientation, triggered: "false" },
    });
  }

  // Levers and buttons are generated by the mount direction rule in
  // emoji/directions.ts, so every button type uses <block>_<direction> names.

  return defs;
}
