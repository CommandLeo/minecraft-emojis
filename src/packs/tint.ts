import type { PackStack } from "./package.ts";
import { loadTexture, type Tex } from "./texture.ts";

export type Rgb = [number, number, number];

interface ItemModel {
  model?: {
    tints?: Array<Record<string, unknown>>;
  };
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function intToRgb(value: number): Rgb {
  const color = value & 0xffffff;
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

/**
 * Biome colormaps are 256x256 textures sampled by temperature and downfall.
 * This mirrors the game's `getColorFromTexture` lookup.
 */
function sampleColormap(
  stack: PackStack,
  kind: "grass" | "foliage",
  temperature: number,
  downfall: number,
  textures: Map<string, Tex | null>,
): Rgb {
  const texture = loadTexture(stack, `colormap/${kind}`, textures);
  if (!texture) {
    return kind === "grass" ? [145, 189, 89] : [119, 171, 47];
  }
  const t = clamp(temperature);
  const d = clamp(downfall) * t;
  const x = Math.min(texture.w - 1, Math.max(0, Math.floor((1 - t) * (texture.w - 1))));
  const y = Math.min(texture.h - 1, Math.max(0, Math.floor((1 - d) * (texture.h - 1))));
  const index = (y * texture.w + x) * 4;
  return [texture.data[index] ?? 0, texture.data[index + 1] ?? 0, texture.data[index + 2] ?? 0];
}

/** Layer indices whose item tint is driven by the item's potion contents. */
export function potionTintLayers(tints: Array<Record<string, unknown>> | undefined): number[] | undefined {
  const layers = tints?.flatMap((tint, index) => (tint.type === "minecraft:potion" ? [index] : [])) ?? [];
  return layers.length > 0 ? layers : undefined;
}

export function resolveTint(
  stack: PackStack,
  tint: Record<string, unknown>,
  textures: Map<string, Tex | null>,
): Rgb | null {
  const type = typeof tint.type === "string" ? tint.type : "";
  if (type === "minecraft:constant" && typeof tint.value === "number") {
    return intToRgb(tint.value);
  }
  if (type === "minecraft:grass" || type === "minecraft:foliage") {
    const temperature = typeof tint.temperature === "number" ? tint.temperature : 0.5;
    const downfall = typeof tint.downfall === "number" ? tint.downfall : 1;
    return sampleColormap(stack, type === "minecraft:grass" ? "grass" : "foliage", temperature, downfall, textures);
  }
  // Item tints (dye, potion, map_color, firework) carry a default color.
  if (typeof tint.default === "number") return intToRgb(tint.default);
  return null;
}

/** Stem color by age: r = age*32, g = 255-age*8, b = age*4 (vanilla stem palette). */
function stemTint(age: number): Rgb {
  return [age * 32, 255 - age * 8, age * 4];
}

/** Attached stems use the mature stem color from the constant palette. */
const ATTACHED_STEM_TINT: Rgb = [224, 199, 28]; // #E0C71C

/**
 * Item models carry a `tints` list indexed by a face's `tintindex` (constant
 * leaf colors, biome grass/foliage). Returns null for unsupported tint types.
 *
 * Some blocks have no item model of their own: potted plants inherit the tint
 * of the plant, and pumpkin/melon stems use the hardcoded stem palette.
 */
export function blockTints(
  stack: PackStack,
  block: string,
  textures: Map<string, Tex | null>,
  age?: number,
): Array<Rgb | null> {
  const item = stack.json<ItemModel>(`items/${block}.json`);
  const tints = item?.model?.tints;
  if (Array.isArray(tints)) return tints.map(tint => resolveTint(stack, tint, textures));

  if (block.startsWith("potted_")) {
    return blockTints(stack, block.slice("potted_".length), textures, age);
  }
  if (block === "pumpkin_stem" || block === "melon_stem") {
    return [stemTint(age ?? 7)];
  }
  if (block === "attached_pumpkin_stem" || block === "attached_melon_stem") {
    return [ATTACHED_STEM_TINT];
  }
  return [];
}
