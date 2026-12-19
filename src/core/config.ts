import type { PackMeta } from "#packs/package";

import pkg from "../../package.json" with { type: "json" };

export const APP_VERSION = pkg.version;
/** Minecraft version used when -v/--minecraft-version is omitted; "latest" resolves to the newest release. */
export const DEFAULT_MC_VERSION = "latest";
export const DEFAULT_SIZE = 32;
/** Inventory icons need more resolution than emojis; 128 matches common emoji limits. */
export const DEFAULT_INVENTORY_SIZE = 128;

/** The 16 dye colors, in vanilla order. Used by color family definitions. */
export const DYE_COLORS = [
  "white",
  "orange",
  "magenta",
  "light_blue",
  "yellow",
  "lime",
  "pink",
  "gray",
  "light_gray",
  "cyan",
  "purple",
  "blue",
  "brown",
  "green",
  "red",
  "black",
] as const;

export type DyeColor = (typeof DYE_COLORS)[number];

const COPPER_STAGES = ["", "exposed", "weathered", "oxidized"] as const;

function copperVariant(stage: string) {
  return {
    prefix: stage ? `${stage}_` : "",
    texture: stage ? `copper_${stage}` : "copper",
    golem: stage ? `copper_golem_${stage}` : "copper_golem",
  };
}

const OXIDATION_VARIANTS = COPPER_STAGES.map(copperVariant);

/** Copper oxidation and waxed variants in block-id prefix order. */
export const COPPER_VARIANTS = [
  ...OXIDATION_VARIANTS,
  ...OXIDATION_VARIANTS.map(variant => ({ ...variant, prefix: `waxed_${variant.prefix}` })),
];

export interface InlinePackSource {
  kind: "inline";
  /** File contents keyed by path relative to `assets/minecraft/`. */
  files: Readonly<Record<string, string | Uint8Array>>;
  meta?: PackMeta;
}

export interface PackSpec {
  name: string;
  source:
    | { kind: "vanilla" }
    | { kind: "modrinth"; project: string; version?: string }
    | { kind: "dir"; path: string }
    | InlinePackSource;
  /** The pack whose blockstates define the block list. Exactly one pack should be the base. */
  base?: boolean;
  /** Asset paths or globs relative to `assets/minecraft/` that are ignored in this pack. */
  disable?: string[];
  /** Asset paths or globs relative to `assets/minecraft/` to allow; other assets fall through. */
  enable?: string[];
}

/**
 * Pack priority is array order: the first pack that contains an asset wins.
 * Modrinth packs resolve the newest version for the selected Minecraft version
 * unless a Modrinth pack source pins one explicitly.
 */
export const DEFAULT_RESOURCE_PACKS: readonly PackSpec[] = [
  {
    // Supplies redstone_wire's 3D models and power indicators; it must outrank
    // Redstone Tweaks, which also overrides that blockstate.
    name: "fancy-dust",
    source: { kind: "modrinth", project: "fancy-dust" },
  },
  {
    name: "3d-rails",
    source: { kind: "modrinth", project: "rails-3d" },
  },
  {
    name: "redstone-tweaks",
    source: { kind: "modrinth", project: "redstone-tweaks" },
    // Allow only the selected redstone blocks. Everything else in RT falls
    // through to vanilla, including its outlined concrete/wool, custom iron
    // door, lectern, daylight detector and jukebox assets. Note blocks use the
    // base textures/item model only, without RT's note overlay.
    enable: [
      "blockstates/cauldron.json",
      "blockstates/comparator.json",
      "blockstates/composter.json",
      "blockstates/dispenser.json",
      "blockstates/dropper.json",
      "blockstates/hopper.json",
      "blockstates/lava_cauldron.json",
      "blockstates/lever.json",
      "blockstates/moving_piston.json",
      "blockstates/observer.json",
      "blockstates/piston.json",
      "blockstates/piston_head.json",
      "blockstates/powder_snow_cauldron.json",
      "blockstates/repeater.json",
      "blockstates/sticky_piston.json",
      "blockstates/water_cauldron.json",
      "items/composter.json",
      "items/dispenser.json",
      "items/dropper.json",
      "items/note_block.json",
      "items/observer.json",
      "items/piston.json",
      "items/sticky_piston.json",
      "models/block/cauldron",
      "models/block/comparator",
      "models/block/composter",
      "models/block/dispenser",
      "models/block/dropper",
      "models/block/hopper",
      "models/block/lever",
      "models/block/note_block/item.json",
      "models/block/observer",
      "models/block/piston",
      "models/block/repeater",
      "textures/block/cauldron",
      "textures/block/comparator",
      "textures/block/composter",
      "textures/block/dispenser",
      "textures/block/dropper",
      "textures/block/hopper",
      "textures/block/lever",
      "textures/block/note_block/powered.png",
      "textures/block/note_block/unpowered.png",
      "textures/block/observer",
      "textures/block/piston",
      "textures/block/repeater",
    ],
  },
];
