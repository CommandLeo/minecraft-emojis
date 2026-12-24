import type { DyeColor } from "#core/config";

import type { BannerPatternLayer } from "./banner-patterns.ts";

export interface BannerPreset {
  base: DyeColor;
  patterns: readonly BannerPatternLayer[];
}

/** Vanilla ominous banner from `Raid.getBannerComponentPatch` in 26.4.1. */
export const OMINOUS_BANNER = {
  base: "white",
  patterns: [
    { pattern: "rhombus", color: "cyan" },
    { pattern: "stripe_bottom", color: "light_gray" },
    { pattern: "stripe_center", color: "gray" },
    { pattern: "border", color: "light_gray" },
    { pattern: "stripe_middle", color: "black" },
    { pattern: "half_horizontal", color: "light_gray" },
    { pattern: "circle", color: "light_gray" },
    { pattern: "border", color: "black" },
  ],
} as const satisfies BannerPreset;
