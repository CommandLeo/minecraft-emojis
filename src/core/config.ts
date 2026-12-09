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

export interface PackSpec {
  name: string;
  source: { kind: "vanilla" } | { kind: "modrinth"; project: string; version?: string } | { kind: "dir"; path: string };
  /** The pack whose blockstates define the block list. Exactly one pack should be the base. */
  base?: boolean;
  /** Asset paths or globs relative to `assets/minecraft/` that are ignored in this pack. */
  disable?: string[];
}

/**
 * Pack priority is array order: the first pack that contains an asset wins.
 * Modrinth packs resolve the newest version for the selected Minecraft version
 * unless --pack-version pins one explicitly.
 */
export const DEFAULT_PACKS: PackSpec[] = [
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
    // RT ships outlined concrete/wool (including the new slabs and stairs), a
    // custom iron door, and custom lectern and daylight detector assets; this set
    // wants vanilla's look. Disable both the blockstates (emoji set) and the item
    // models (inventory set); RT's namespaced models and textures are only
    // referenced from those assets. RT's jukebox models still parent the vanilla
    // `block/cube_top` model, which 26.4 removed, so use vanilla's jukebox too.
    disable: [
      "blockstates/*_concrete*.json",
      "blockstates/*_wool*.json",
      "blockstates/iron_door.json",
      "blockstates/*lectern*.json",
      "blockstates/*daylight_detector*.json",
      "blockstates/jukebox.json",
      "items/*_concrete*.json",
      "items/*_wool*.json",
      "items/*lectern*.json",
      "items/*daylight_detector*.json",
      "items/jukebox.json",
    ],
  },
  {
    name: "vanilla",
    source: { kind: "vanilla" },
    base: true,
  },
];
