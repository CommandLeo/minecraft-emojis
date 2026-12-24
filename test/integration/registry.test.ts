import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import { readJson } from "#core/cache";
import { DEFAULT_RESOURCE_PACKS } from "#core/config";
import { setSilent } from "#core/log";
import { decodePng } from "#core/png";
import { OMINOUS_BANNER } from "#emoji/banner-presets";
import { baseBlockNames } from "#emoji/generate";
import { buildEmojiRegistry, type EmojiRegistry } from "#emoji/registry";
import { EmptyRenderError, renderEmoji } from "#emoji/render";
import { buildInventoryIcons } from "#inventory/icons";
import { renderInventoryIcon } from "#inventory/render";
import { ensurePacks } from "#packs/ensure";
import { PackResolver } from "#packs/resolver";

const cacheDir = path.resolve(".cache");

// Use the latest release already known to the cache, so a cold run skips and a
// warm run does not refresh the manifest.
const cachedManifest = readJson<{ latest: { release: string } }>(path.join(cacheDir, "version_manifest_v2.json"));
const mcVersion = cachedManifest?.latest.release ?? "latest";

const vanillaReady = fs.existsSync(path.join(cacheDir, "jars", mcVersion, "client.jar"));
const packsReady = DEFAULT_RESOURCE_PACKS.filter(spec => spec.source.kind === "modrinth").every(spec => {
  if (spec.source.kind !== "modrinth") return false;
  const project = path.join(cacheDir, "packs", spec.source.project);
  if (!fs.existsSync(project)) return false;
  return fs.readdirSync(project).some(version => fs.existsSync(path.join(project, version, "pack.zip")));
});
const ready = vanillaReady && packsReady;
const testIf = ready ? test : test.skip;

interface Workspace {
  registry: EmojiRegistry;
  resolver: PackResolver;
}

let pending: Promise<Workspace> | undefined;

function workspace(): Promise<Workspace> {
  pending ??= (async () => {
    setSilent(true);
    const setup = await ensurePacks({ mcVersion, cacheDir });
    const resolver = new PackResolver(setup.stack);
    return { registry: buildEmojiRegistry(resolver), resolver };
  })();
  return pending;
}

testIf("the registry is one emoji set", async () => {
  const { registry } = await workspace();
  expect(registry.emojis.length).toBeGreaterThan(2_000);
  for (const name of [
    "white_concrete",
    "oak_leaves",
    "observer_front",
    "piston_extended_up",
    "barrel_front",
    "oak_button_front",
    "polished_deepslate_wall",
    "chest",
    "chest_double_left",
    "trapped_chest",
    "trapped_chest_double_right",
    "ender_chest",
    "copper_chest",
    "exposed_copper_chest",
    "weathered_copper_chest",
    "oxidized_copper_chest",
    "waxed_copper_chest",
    "waxed_exposed_copper_chest",
    "waxed_weathered_copper_chest",
    "waxed_oxidized_copper_chest",
    "skeleton_skull",
    "skeleton_skull_left",
    "skeleton_skull_right",
    "skeleton_wall_skull_front",
    "skeleton_wall_skull_left",
    "skeleton_wall_skull_right",
    "dragon_head",
    "piglin_head",
    "player_head",
    "decorated_pot",
    "note_block_on",
    "jukebox",
    "white_banner",
    "white_banner_left",
    "white_banner_right",
    "white_wall_banner_front",
    "red_wall_banner_left",
    "black_wall_banner_right",
    "cauldron",
    "water_cauldron",
    "amethyst_cluster_left",
    "ice_crystal_left",
    "oak_wall_sign_left",
    "oak_shelf_left",
    "shelf_mushroom_left",
    "oak_hanging_sign_front",
    "oak_hanging_sign_side",
    "oak_wall_hanging_sign_side",
    "heavy_core",
    "conduit",
    "copper_golem_statue",
    "waxed_oxidized_copper_golem_statue",
    "copper_bulb_off",
    "copper_bulb_on",
    "stonecutter_front",
    "tripwire",
    "trial_spawner",
    "anvil_front",
    "anvil_side",
    "red_bed_foot",
    "red_bed_head",
    "large_fern_bottom",
    "large_fern_top",
    "sunflower_bottom",
    "sunflower_top",
    "cocoa_2_front",
    "candle_4",
    "end_rod_up",
    "exposed_lightning_rod_up",
    "big_dripleaf_front",
    "big_dripleaf_stem_front",
    "calibrated_sculk_sensor_front",
    "small_dripleaf_front",
    "oak_log",
    "oak_log_top",
    "stripped_oak_log_top",
    "crimson_stem_top",
    "stripped_crimson_stem_top",
    "bamboo_block_top",
    "stripped_bamboo_block_top",
    "leaf_litter",
    "amethyst_cluster_up",
    "iron_chain_horizontal",
    "beehive_full",
    "bee_nest_full",
    "brain_coral_fan",
    "brain_coral_wall_fan_left",
    "brain_coral_wall_fan_right",
    "bell_left",
    "bell_right",
    "tripwire_hook_left",
    "hopper_front",
    "redstone_dust_off",
    "redstone_dust_on",
    "redstone_dust_off_top",
    "redstone_dust_on_top",
    "pink_petals",
    "wildflowers",
    "rail_straight_top",
    "powered_rail_straight_off_top",
    "glass_pane_left",
    "glass_pane_right",
    "glass_pane_double",
    "polished_deepslate_wall_left",
    "polished_deepslate_wall_right",
    "polished_deepslate_wall_double",
    "oak_fence_left",
    "oak_fence_right",
    "oak_fence_double",
    "iron_bars_left",
    "iron_bars_right",
    "iron_bars_double",
  ]) {
    expect(registry.get(name), name).toBeDefined();
  }
  for (const name of [
    "cauldron_empty",
    "cauldron_level1",
    "stonecutter_left",
    "stonecutter_right",
    "anvil_left",
    "anvil_right",
    "red_bed_front",
    "red_bed_left",
    "red_bed_right",
    "brain_coral_wall_fan_front",
    "copper_bulb",
    "redstone_wire",
    "observer_bottom",
    "piston_bottom",
    "sticky_piston_bottom",
    "piston_extended_bottom",
    "piston_head_bottom",
    "sticky_piston_head_bottom",
    "dropper_bottom",
    "dispenser_bottom",
    "hopper_bottom",
    "pink_petals_front",
    "pink_petals_left",
    "wildflowers_front",
    "wheat_mature",
    "beetroots_mature",
    "carrots_mature",
    "potatoes_mature",
    "nether_wart_mature",
    "cocoa_mature",
    "cocoa_front",
    "cocoa_left",
    "end_rod_front",
    "lightning_rod_front",
    "big_dripleaf_left",
    "big_dripleaf_right",
    "big_dripleaf_stem_left",
    "big_dripleaf_stem_right",
    "calibrated_sculk_sensor_left",
    "calibrated_sculk_sensor_right",
    "small_dripleaf_left",
    "small_dripleaf_right",
  ]) {
    expect(registry.get(name), name).toBeUndefined();
  }
  expect(registry.skipped.some(skip => skip.block === "chest")).toBe(false);
  expect(registry.skipped.some(skip => skip.block === "skeleton_skull")).toBe(false);
  expect(registry.skipped.some(skip => skip.block === "decorated_pot")).toBe(false);
  expect(registry.skipped.some(skip => skip.block === "white_banner")).toBe(false);
  expect(registry.skipped.some(skip => skip.block === "white_wall_banner")).toBe(false);
  expect(registry.skipped.some(skip => skip.block === "water")).toBe(false);
  expect(registry.skipped.some(skip => skip.block === "bubble_column")).toBe(false);
});

testIf("the primary emoji map holds one emoji per block", async () => {
  const { registry } = await workspace();
  expect(registry.primaryEmojis.size).toBeGreaterThan(1_100);
  for (const [block, name] of [
    ["observer", "observer_front"],
    ["cauldron", "cauldron"],
    ["water_cauldron", "water_cauldron"],
    ["red_bed", "red_bed_head"],
    ["oak_stairs", "oak_stairs_bottom_left"],
    ["oak_slab", "oak_slab_bottom"],
    ["oak_trapdoor", "oak_trapdoor_bottom_front"],
    ["oak_fence", "oak_fence_double"],
    ["glass_pane", "glass_pane_double"],
    ["copper_bulb", "copper_bulb_off"],
    ["wheat", "wheat"],
    ["beetroots", "beetroots"],
    ["carrots", "carrots"],
    ["potatoes", "potatoes"],
    ["nether_wart", "nether_wart"],
    ["cocoa", "cocoa_2_front"],
    ["candle", "candle_4"],
    ["sunflower", "sunflower_top"],
    ["large_fern", "large_fern_top"],
    ["end_rod", "end_rod_up"],
    ["lightning_rod", "lightning_rod_up"],
    ["beehive", "beehive_full"],
    ["oak_log", "oak_log"],
    ["white_glazed_terracotta", "white_glazed_terracotta"],
    ["amethyst_cluster", "amethyst_cluster_up"],
    ["ice_crystal", "ice_crystal_up"],
    ["iron_chain", "iron_chain_horizontal"],
    ["rail", "rail_straight_top"],
    ["powered_rail", "powered_rail_straight_off_top"],
    ["hopper", "hopper_down"],
    ["attached_pumpkin_stem", "attached_pumpkin_stem_right"],
    ["attached_melon_stem", "attached_melon_stem_right"],
    ["redstone_wire", "redstone_dust_off"],
    ["bubble_column", "water_source"],
    ["repeater", "repeater_1_off_right"],
    ["comparator", "comparator_compare_off_right"],
    ["piston_head", "piston_head_right"],
    ["skeleton_wall_skull", "skeleton_wall_skull_left"],
    ["creeper_wall_head", "creeper_wall_head_left"],
    ["white_wall_banner", "white_wall_banner_left"],
    ["torch", "torch"],
    ["tripwire_hook", "tripwire_hook_left"],
    ["wall_torch", "wall_torch_left"],
    ["soul_torch", "soul_torch"],
    ["soul_wall_torch", "soul_wall_torch_left"],
    ["copper_torch", "copper_torch"],
    ["copper_wall_torch", "copper_wall_torch_left"],
    ["redstone_torch", "redstone_torch_floor"],
    ["redstone_wall_torch", "redstone_torch_wall_left"],
  ] as const) {
    expect(registry.primaryEmoji(block), block).toBe(name);
  }
  expect(registry.primaryEmoji("air")).toBeUndefined();
  for (const name of [
    "wall_torch_left",
    "tripwire_hook_left",
    "amethyst_cluster_left",
    "large_amethyst_bud_left",
    "ice_crystal_left",
    "oak_wall_sign_left",
    "oak_shelf_left",
    "shelf_mushroom_left",
  ]) {
    const def = registry.get(name);
    expect(def?.kind === "block" && def.state?.facing, name).toBe("east");
  }
  for (const name of registry.primaryEmojis.values()) expect(registry.get(name), name).toBeDefined();
  const defs = registry.primaryDefs();
  expect(defs).toHaveLength(new Set(registry.primaryEmojis.values()).size);
  expect(registry.select({ primary: true })).toEqual(defs);
});

testIf("items map to inventory sprites or their block emoji", async () => {
  const { registry } = await workspace();
  expect(registry.itemEmojis.size).toBeGreaterThan(1_500);

  expect(registry.itemEmoji("apple")).toBe("apple");
  expect(registry.get("apple")?.kind).toBe("sprite");
  expect(registry.itemEmoji("note_block")).toBe("note_block");
  expect(registry.itemEmoji("oak_door")).toBe("oak_door_item");
  expect(registry.itemEmoji("oak_hanging_sign")).toBe("oak_hanging_sign_item");
  expect(registry.itemEmoji("cauldron")).toBe("cauldron_item");
  expect(registry.itemEmoji("acacia_sapling")).toBe("acacia_sapling_item");
  expect(registry.itemEmoji("oak_log")).toBe(registry.primaryEmoji("oak_log"));
  expect(registry.itemEmoji("rail")).toBe("rail_straight_top");
  expect(registry.itemEmoji("detector_rail")).toBe("detector_rail_straight_off_top");
  expect(registry.itemEmoji("shield")).toBe("shield");
  expect(registry.primaryEmoji("barrier")).toBe("barrier_item");
  expect(registry.get("barrier_item")?.kind).toBe("sprite");

  const campfire = registry.get("campfire_front");
  expect(campfire?.kind === "block" && campfire.state?.lit).toBe("true");
  expect(registry.get("campfire_side")?.kind).toBe("block");
  const unlitCampfire = registry.get("campfire_off_side");
  expect(unlitCampfire?.kind === "block" && unlitCampfire.state?.lit).toBe("false");
  expect(registry.get("soul_campfire_off_front")?.kind).toBe("block");

  const scaffold = registry.get("scaffolding_bottom");
  expect(scaffold?.kind === "block" && scaffold.state?.bottom).toBe("true");

  // Rail item icons reuse the top view; ascending rails have no top duplicate.
  expect(registry.get("rail")).toBeUndefined();
  expect(registry.get("rail_ascending_left_top")).toBeUndefined();
  expect(registry.get("rail_ascending_right_top")).toBeUndefined();
  expect(registry.get("powered_rail_ascending_left_off_top")).toBeUndefined();
  expect(registry.get("rail_straight_top")).toBeDefined();
  expect(registry.get("powered_rail_straight_on")).toBeDefined();
  expect(registry.get("powered_rail_ascending_left_on")).toBeDefined();
  expect(registry.get("activator_rail_ascending_left_on")).toBeDefined();
  expect(registry.get("activator_rail_ascending_right_on")).toBeDefined();

  for (const name of registry.itemEmojis.values()) expect(registry.get(name), name).toBeDefined();
});

testIf("inventory icons cover every item", async () => {
  const { registry, resolver } = await workspace();
  const result = buildInventoryIcons(resolver, registry.itemEmojis);
  expect(result.items.length).toBeGreaterThan(1_600);
  expect(result.icons.length).toBeGreaterThan(1_600);

  const kinds = new Map(result.icons.map(icon => [icon.item, icon.kind]));
  expect(kinds.get("oak_log")).toBe("model");
  expect(kinds.get("oak_fence")).toBe("model");
  expect(kinds.get("apple")).toBe("sprite");
  expect(kinds.get("diamond_sword")).toBe("sprite");
  expect(kinds.get("chest")).toBe("special");
  expect(kinds.get("red_bed")).toBe("model");
  expect(result.skipped.some(skip => skip.item === "air")).toBe(true);
  expect(result.skipped.some(skip => skip.item === "shield")).toBe(false);
  const shield = result.icons.find(candidate => candidate.item === "shield");
  expect(shield?.kind === "special" && shield.emoji).toBe("shield");

  // Redstone Tweaks' outlined wool/concrete item models must stay disabled.
  for (const item of ["white_wool", "white_concrete", "white_wool_stairs", "black_concrete_slab"]) {
    const icon = result.icons.find(candidate => candidate.item === item);
    if (!icon || icon.kind !== "model") throw new Error(`missing model icon for ${item}`);
    expect(icon.parts[0]?.ref, item).toBe(`minecraft:block/${item}`);
  }

  // Item forms must not carry Redstone Tweaks' power indicators.
  for (const item of ["dropper", "dispenser"]) {
    const icon = result.icons.find(candidate => candidate.item === item);
    if (!icon || icon.kind !== "model") throw new Error(`missing model icon for ${item}`);
    expect(icon.parts[0]?.ref, item).toBe(`block/${item}/no_indicator/regular`);
  }

  // Lecterns and daylight detectors use vanilla assets in both sets.
  for (const item of ["lectern", "daylight_detector"]) {
    const icon = result.icons.find(candidate => candidate.item === item);
    if (!icon || icon.kind !== "model") throw new Error(`missing model icon for ${item}`);
    expect(icon.parts[0]?.ref, item).toBe(`minecraft:block/${item}`);
  }
  expect(resolver.pick("lectern", { facing: "south" }).map(pick => pick.model)).toContain("minecraft:block/lectern");
  expect(resolver.pick("daylight_detector", { inverted: "false" }).map(pick => pick.model)).toContain(
    "minecraft:block/daylight_detector",
  );

  // Redstone dust comes from the built-in inline pack.
  expect(
    resolver
      .pick("redstone_wire", { east: "side", north: "none", power: "0", south: "none", west: "side" })
      .map(pick => pick.model),
  ).toContain("minecraft:block/inline_redstone_dust");

  // Selected redstone blocks use Redstone Tweaks' assets.
  expect(resolver.pick("piston", { extended: "false", facing: "north" }).map(pick => pick.model)).toContain(
    "minecraft:block/piston/normal",
  );
  expect(
    resolver
      .pick("repeater", { delay: "1", facing: "north", locked: "false", powered: "false" })
      .map(pick => pick.model),
  ).toContain("minecraft:block/repeater/1");
  expect(
    resolver.pick("comparator", { facing: "north", mode: "compare", powered: "false" }).map(pick => pick.model),
  ).toContain("minecraft:block/comparator/off");
  expect(resolver.pick("cauldron").map(pick => pick.model)).toContain("minecraft:block/cauldron/empty");
  expect(resolver.pick("composter", { level: "0" }).map(pick => pick.model)).toContain("minecraft:block/composter/0");
  expect(resolver.pick("observer", { facing: "south", powered: "false" }).map(pick => pick.model)).toContain(
    "minecraft:block/observer/off",
  );
  expect(resolver.pick("hopper", { enabled: "true", facing: "down" }).map(pick => pick.model)).toContain(
    "minecraft:block/hopper/down",
  );
  expect(
    resolver.pick("lever", { face: "floor", facing: "north", powered: "false" }).map(pick => pick.model),
  ).toContain("minecraft:block/lever/off");

  // Noteblocks keep the plain base assets and RT item/block model without RT's blockstate/note overlay.
  expect(
    resolver.pick("note_block", { instrument: "harp", note: "0", powered: "false" }).map(pick => pick.model),
  ).toContain("minecraft:block/note_block");
  expect(resolver.texture("block/note_block/powered")).toBeTruthy();
  expect(resolver.texture("block/note_block/instrument/harp")).toBeNull();
  expect(resolver.texture("block/note_block/unpowered/0")).toBeNull();
  const noteBlock = registry.get("note_block");
  expect(noteBlock).toBeDefined();
  if (resolver.texture("block/note_block/unpowered")) {
    expect(noteBlock?.kind === "model" && noteBlock.model.textures.all).toBe("block/note_block/unpowered");
  } else {
    expect(noteBlock?.kind).toBe("block");
  }
  const noteBlockOn = registry.get("note_block_on");
  expect(noteBlockOn?.kind === "model" && noteBlockOn.model.textures.all).toBe("block/note_block/powered");
  const noteBlockIcon = result.icons.find(candidate => candidate.item === "note_block");
  if (!noteBlockIcon || noteBlockIcon.kind !== "model") throw new Error("missing model icon for note_block");
  const noteBlockRef = noteBlockIcon.parts[0]?.ref;
  expect(noteBlockRef === "minecraft:block/note_block" || noteBlockRef === "minecraft:block/note_block/item").toBe(
    true,
  );

  // Redstone Tweaks' jukebox models parent a vanilla model that 26.4 removed.
  const jukebox = result.icons.find(candidate => candidate.item === "jukebox");
  if (!jukebox || jukebox.kind !== "model") throw new Error("missing model icon for jukebox");
  expect(jukebox.parts[0]?.ref).toBe("minecraft:block/jukebox");
  expect(resolver.pick("jukebox").map(pick => pick.model)).toContain("minecraft:block/jukebox");

  const context = { resolver, getEmoji: (name: string) => registry.get(name) };
  for (const item of ["oak_log", "oak_fence", "apple", "chest", "red_bed", "skeleton_skull"]) {
    const icon = result.icons.find(candidate => candidate.item === item);
    if (!icon) throw new Error(`missing inventory icon for ${item}`);
    expect(() => renderInventoryIcon(icon, context, { size: 32 }), item).not.toThrow();
  }
});

testIf("potion-tinted item sprites accept a colour override", async () => {
  const { registry, resolver } = await workspace();
  const context = { resolver, getEmoji: (name: string) => registry.get(name) };
  for (const item of ["potion", "splash_potion", "lingering_potion", "tipped_arrow"]) {
    const def = registry.get(item);
    expect(def?.kind, item).toBe("sprite");
    if (!def || def.kind !== "sprite") continue;
    expect(def.potionTintLayers, item).toEqual([0]);
    const plain = renderEmoji(def, context, { size: 32 }).png;
    const tinted = renderEmoji(def, context, { size: 32, tint: "#ff0000" }).png;
    expect(tinted.equals(plain), item).toBe(false);
  }
  const icon = buildInventoryIcons(resolver, registry.itemEmojis, { items: ["tipped_arrow"] }).icons[0];
  expect(icon?.kind === "sprite" && icon.potionTintLayers).toEqual([0]);
});

testIf("custom banner patterns render in emoji and inventory poses", async () => {
  const { registry, resolver } = await workspace();
  const context = { resolver, getEmoji: (name: string) => registry.get(name) };
  const bannerPatterns = [
    { pattern: "creeper", color: "black" as const },
    { pattern: "border", color: "red" as const },
  ];
  for (const name of ["white_banner", "white_wall_banner_front"]) {
    const def = registry.get(name);
    if (!def) throw new Error(`missing ${name}`);
    const plain = renderEmoji(def, context, { size: 32 }).png;
    const patterned = renderEmoji(def, context, { size: 32, bannerPatterns }).png;
    expect(patterned.equals(plain), name).toBe(false);
  }
  for (const name of ["white_banner_left", "white_banner_right", "white_wall_banner_left", "white_wall_banner_right"]) {
    const def = registry.get(name);
    if (!def) throw new Error(`missing ${name}`);
    expect(() => renderEmoji(def, context, { size: 32, bannerPatterns }), name).not.toThrow();
  }
  const icon = buildInventoryIcons(resolver, registry.itemEmojis, { items: ["white_banner"] }).icons[0];
  if (!icon) throw new Error("missing white_banner inventory icon");
  const plain = renderInventoryIcon(icon, context, { size: 64 }).png;
  const patterned = renderInventoryIcon(icon, context, { size: 64, bannerPatterns }).png;
  expect(patterned.equals(plain)).toBe(false);
});

testIf("the ominous banner preset renders", async () => {
  const { registry, resolver } = await workspace();
  const context = { resolver, getEmoji: (name: string) => registry.get(name) };
  const def = registry.get(`${OMINOUS_BANNER.base}_banner`);
  if (!def) throw new Error("missing ominous base banner");
  const plain = renderEmoji(def, context, { size: 32 }).png;
  const ominous = renderEmoji(def, context, { size: 32, bannerPatterns: OMINOUS_BANNER.patterns }).png;
  expect(ominous.equals(plain)).toBe(false);
});

testIf("shield banners render in emoji and inventory poses", async () => {
  const { registry, resolver } = await workspace();
  const context = { resolver, getEmoji: (name: string) => registry.get(name) };
  const def = registry.get("shield");
  if (!def) throw new Error("missing shield emoji");
  const bannerPatterns = [
    { pattern: "creeper", color: "light_blue" as const },
    { pattern: "border", color: "white" as const },
  ];
  const plain = renderEmoji(def, context, { size: 64 }).png;
  const dyed = renderEmoji(def, context, { size: 64, bannerColor: "black" }).png;
  const patterned = renderEmoji(def, context, { size: 64, bannerColor: "black", bannerPatterns }).png;
  expect(dyed.equals(plain)).toBe(false);
  expect(patterned.equals(dyed)).toBe(false);

  const icon = buildInventoryIcons(resolver, registry.itemEmojis, { items: ["shield"] }).icons[0];
  if (!icon) throw new Error("missing shield inventory icon");
  const inventoryPlain = renderInventoryIcon(icon, context, { size: 64 }).png;
  const inventoryPatterned = renderInventoryIcon(icon, context, {
    size: 64,
    bannerColor: "black",
    bannerPatterns,
  }).png;
  expect(inventoryPatterned.equals(inventoryPlain)).toBe(false);
});

testIf("every inventory icon renders", async () => {
  const { registry, resolver } = await workspace();
  const result = buildInventoryIcons(resolver, registry.itemEmojis);
  const context = { resolver, getEmoji: (name: string) => registry.get(name) };
  const empty: string[] = [];
  for (const icon of result.icons) {
    try {
      renderInventoryIcon(icon, context, { size: 32 });
    } catch (error) {
      if (error instanceof EmptyRenderError) empty.push(icon.item);
      else throw error;
    }
  }
  expect(empty.toSorted()).toEqual([]);
});

testIf("potted plants and stems are tinted", async () => {
  const { registry, resolver } = await workspace();
  const context = { resolver, getEmoji: (name: string) => registry.get(name) };
  for (const name of [
    "potted_fern",
    "attached_pumpkin_stem_front",
    "attached_melon_stem_front",
    "pumpkin_stem",
    "melon_stem",
  ]) {
    const def = registry.get(name);
    if (!def) continue;
    let image;
    try {
      image = decodePng(renderEmoji(def, context, { size: 32 }).png);
    } catch (error) {
      if (error instanceof EmptyRenderError) continue;
      throw error;
    }
    let colored = false;
    for (let index = 0; index < image.data.length; index += 4) {
      if ((image.data[index + 3] ?? 0) === 0) continue;
      const r = image.data[index] ?? 0;
      const g = image.data[index + 1] ?? 0;
      const b = image.data[index + 2] ?? 0;
      if (r !== g || g !== b) {
        colored = true;
        break;
      }
    }
    expect(colored, `${name} should be tinted`).toBe(true);
  }
});

testIf("directional variants cover the requested screen directions", async () => {
  const { registry, resolver } = await workspace();
  const expected = [
    "oak_button_front",
    "oak_button_bottom",
    "lever_front",
    "lever_front_on",
    "lever_left_on",
    "lever_right_on",
    "lever_top_on",
    "lever_bottom_on",
    "piston_down",
    "sticky_piston_down",
    "piston_extended_down",
    "piston_head_down",
    "sticky_piston_head_down",
    "observer_down",
    "dropper_down",
    "dispenser_down",
    "hopper_down",
    "oak_shelf_front",
    "oak_shelf_left",
    "oak_shelf_right",
    "oak_slab_bottom",
    "oak_slab_top",
    "oak_stairs_bottom_left",
    "oak_stairs_top_left",
    "oak_stairs_bottom_right",
    "oak_stairs_top_right",
    "oak_stairs_bottom_front",
    "oak_stairs_top_front",
    "stone_button_front",
    "grindstone_front",
    "oak_door_bottom_front",
    "oak_door_bottom_left",
    "oak_door_bottom_right",
    "oak_door_top_front",
    "oak_door_top_left",
    "oak_door_top_right",
    "iron_door_bottom_front",
    "iron_door_top_front",
    "iron_trapdoor_top",
    "iron_trapdoor_bottom",
    "iron_trapdoor_bottom_front",
    "iron_trapdoor_bottom_left",
    "iron_trapdoor_bottom_right",
    "oak_fence_gate_front",
    "oak_wall_hanging_sign_front",
    "oak_trapdoor_top",
    "oak_trapdoor_bottom",
    "oak_trapdoor_bottom_front",
    "oak_trapdoor_bottom_left",
    "oak_trapdoor_bottom_right",
    "barrel_front",
    "barrel_side",
    "barrel_up",
    "barrel_down",
    "redstone_torch_wall_front",
    "redstone_torch_wall_front_off",
    "beehive_front",
    "beehive_side",
    "bee_nest_side",
    "hopper_front",
    "repeater_front",
    "white_glazed_terracotta",
    "rail_straight",
    "rail_ascending_right",
    "rail_ascending_left",
    "detector_rail_straight_off",
    "detector_rail_straight_on",
    "detector_rail_ascending_right_off",
    "detector_rail_ascending_left_on",
    "bell_ceiling",
    "bell_left",
    "bell_right",
    "polished_deepslate_wall",
    "polished_deepslate_wall_left",
    "polished_deepslate_wall_right",
    "tripwire",
    "potted_fern",
    "attached_pumpkin_stem_front",
    "attached_melon_stem_front",
  ];
  for (const name of expected) expect(registry.get(name), name).toBeDefined();

  expect(registry.get("oak_wood_top")).toBeUndefined();

  // Directional blocks are represented by named directions, not a plain base.
  for (const name of [
    "button_bottom",
    "oak_button",
    "oak_shelf",
    "oak_fence_gate",
    "iron_door_front_bottom",
    "barrel_vertical",
    "barrel_horizontal",
    "beehive_left",
    "beehive_right",
    "bee_nest_left",
    "bee_nest_right",
    "redstone_wall_torch_front",
    "oak_fence_gate_left",
    "oak_fence_gate_right",
    "oak_wall_hanging_sign_left",
    "oak_wall_hanging_sign_right",
    "white_glazed_terracotta_front",
    "white_glazed_terracotta_left",
    "white_glazed_terracotta_right",
  ]) {
    expect(registry.get(name), name).toBeUndefined();
  }

  const backs = registry.emojis.filter(def => def.name.endsWith("_back")).map(def => def.name);
  expect(backs).toEqual(["observer_back"]);

  const context = { resolver, getEmoji: (name: string) => registry.get(name) };
  for (const name of [
    "oak_shelf_left",
    "oak_shelf_right",
    "oak_shelf_front",
    "stone_button_front",
    "oak_door_bottom_front",
    "oak_trapdoor_bottom_front",
    "oak_stairs_bottom_left",
    "grindstone_front",
  ]) {
    const def = registry.get(name);
    if (!def) throw new Error(`missing ${name}`);
    expect(() => renderEmoji(def, context, { size: 32 }), name).not.toThrow();
  }
});

testIf("every fence gate has an open variant", async () => {
  const { registry, resolver } = await workspace();
  const gates = baseBlockNames(resolver).filter(block => block.endsWith("_fence_gate"));
  expect(gates.length).toBeGreaterThan(0);
  for (const gate of gates) expect(registry.get(`${gate}_open`), gate).toBeDefined();
});

testIf(
  "every registry emoji renders or is a known flat model",
  async () => {
    const { registry, resolver } = await workspace();
    const context = { resolver, getEmoji: (name: string) => registry.get(name) };
    const empty: string[] = [];
    for (const def of registry.emojis) {
      try {
        renderEmoji(def, context, { size: 32 });
      } catch (error) {
        if (error instanceof EmptyRenderError) empty.push(def.name);
        else throw error;
      }
    }
    expect(empty.toSorted()).toEqual([]);
  },
  120_000,
);
