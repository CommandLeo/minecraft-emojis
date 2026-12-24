import { DYE_COLORS, type DyeColor } from "#core/config";
import { isPackName } from "#packs/package";
import type { PackResolver } from "#packs/resolver";
import type { Tex } from "#packs/texture";
import type { Rgb } from "#packs/tint";

import type { BannerSurface } from "./types.ts";

/** Vanilla DyeColor.getTextureDiffuseColor values. */
export const DYE_TINTS: Record<DyeColor, Rgb> = {
  white: [250, 250, 250],
  orange: [249, 128, 29],
  magenta: [199, 78, 189],
  light_blue: [58, 179, 218],
  yellow: [254, 216, 61],
  lime: [128, 199, 31],
  pink: [243, 139, 170],
  gray: [71, 79, 82],
  light_gray: [157, 157, 151],
  cyan: [22, 156, 156],
  purple: [137, 50, 184],
  blue: [60, 68, 170],
  brown: [131, 84, 50],
  green: [94, 124, 22],
  red: [176, 46, 38],
  black: [29, 29, 33],
};

const BANNER_CLOTH_REF = "entity/banner/base";
const SHIELD_SURFACE_REF = "entity/shield/shield_base_nopattern";
const SHIELD_BASE_REF = "entity/shield/shield_base";
const SHIELD_PATTERN_BASE_REF = "entity/shield/base";

export interface BannerPatternLayer {
  /** Vanilla pattern id, matching the banner or shield pattern texture. */
  pattern: string;
  color: DyeColor;
}

function dyeTint(color: DyeColor, subject: string): Rgb {
  const tint = DYE_TINTS[color];
  if (!tint || !DYE_COLORS.includes(color)) throw new Error(`${subject}: unknown dye colour '${color}'`);
  return tint;
}

function patternTexture(resolver: PackResolver, surface: BannerSurface, name: string, expected: Tex): Tex {
  if (!isPackName(name)) throw new Error(`invalid ${surface} pattern '${name}'`);
  const pattern = resolver.texture(`entity/${surface}/${name}`);
  if (!pattern) throw new Error(`unknown ${surface} pattern '${name}'`);
  if (pattern.w !== expected.w || pattern.h !== expected.h) {
    throw new Error(`${surface} pattern '${name}' is ${pattern.w}x${pattern.h}, expected ${expected.w}x${expected.h}`);
  }
  return pattern;
}

function blendOnto(data: Uint8ClampedArray, pattern: Tex, tint: Rgb): void {
  for (let index = 0; index < data.length; index += 4) {
    const sourceAlpha = (pattern.data[index + 3] ?? 0) / 255;
    if (sourceAlpha === 0) continue;
    const destinationAlpha = (data[index + 3] ?? 0) / 255;
    const outAlpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha);
    const keep = destinationAlpha * (1 - sourceAlpha);
    data[index] = ((((pattern.data[index] ?? 0) * tint[0]) / 255) * sourceAlpha + (data[index] ?? 0) * keep) / outAlpha;
    data[index + 1] =
      ((((pattern.data[index + 1] ?? 0) * tint[1]) / 255) * sourceAlpha + (data[index + 1] ?? 0) * keep) / outAlpha;
    data[index + 2] =
      ((((pattern.data[index + 2] ?? 0) * tint[2]) / 255) * sourceAlpha + (data[index + 2] ?? 0) * keep) / outAlpha;
    data[index + 3] = outAlpha * 255;
  }
}

function finishTexture(data: Uint8ClampedArray, width: number, height: number): Tex {
  let translucent = false;
  for (let index = 3; index < data.length; index += 4) {
    const alpha = data[index] ?? 0;
    if (alpha > 0 && alpha < 255) {
      translucent = true;
      break;
    }
  }
  return { w: width, h: height, data, translucent };
}

/** Paints the base cloth and each pattern layer in order into one 64x64 texture. */
export function composeBannerTexture(
  resolver: PackResolver,
  base: DyeColor,
  patterns: readonly BannerPatternLayer[],
): Tex {
  const baseTexture = resolver.tintedTexture(BANNER_CLOTH_REF, dyeTint(base, "banner"));
  if (!baseTexture) throw new Error("missing banner cloth texture");
  const data = new Uint8ClampedArray(baseTexture.data);

  for (const layer of patterns) {
    const pattern = patternTexture(resolver, "banner", layer.pattern, baseTexture);
    blendOnto(data, pattern, dyeTint(layer.color, `banner pattern '${layer.pattern}'`));
  }
  return finishTexture(data, baseTexture.w, baseTexture.h);
}

/** Paints a shield's banner field and pattern layers in order into its texture. */
export function composeShieldTexture(
  resolver: PackResolver,
  base: DyeColor,
  patterns: readonly BannerPatternLayer[],
): Tex {
  const underlay = resolver.texture(SHIELD_BASE_REF);
  if (!underlay) throw new Error("missing shield base texture");
  const basePattern = resolver.texture(SHIELD_PATTERN_BASE_REF);
  if (!basePattern) throw new Error("missing shield pattern base texture");
  if (basePattern.w !== underlay.w || basePattern.h !== underlay.h) {
    throw new Error(`shield pattern base is ${basePattern.w}x${basePattern.h}, expected ${underlay.w}x${underlay.h}`);
  }
  const data = new Uint8ClampedArray(underlay.data);
  blendOnto(data, basePattern, dyeTint(base, "shield banner"));

  for (const layer of patterns) {
    const pattern = patternTexture(resolver, "shield", layer.pattern, underlay);
    blendOnto(data, pattern, dyeTint(layer.color, `shield pattern '${layer.pattern}'`));
  }
  return finishTexture(data, underlay.w, underlay.h);
}

/** Builds the texture override for a banner or shield, or undefined when no banner is painted. */
export function composeBannerSurface(
  resolver: PackResolver,
  surface: BannerSurface,
  baseColor: DyeColor | undefined,
  patterns: readonly BannerPatternLayer[] | undefined,
): { ref: string; texture: Tex } | undefined {
  const layers = patterns ?? [];
  if (surface === "shield" && baseColor === undefined && layers.length === 0) return undefined;
  if (surface === "banner") {
    if (!baseColor) throw new Error("banner base colour is required");
    return { ref: BANNER_CLOTH_REF, texture: composeBannerTexture(resolver, baseColor, layers) };
  }
  return { ref: SHIELD_SURFACE_REF, texture: composeShieldTexture(resolver, baseColor ?? "white", layers) };
}
