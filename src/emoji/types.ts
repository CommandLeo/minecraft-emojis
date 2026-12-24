import type { DyeColor } from "#core/config";
import type { Element, Model } from "#packs/model";
import type { Rgb } from "#packs/tint";
import type { View } from "#render/math";

export interface BaseDef {
  name: string;
  /** Camera side. Defaults to south. */
  view?: View;
  /** Tint applied to every face (fluids, explicit overrides). */
  tint?: Rgb;
  /** Block ids this special represents when it is not named after one (water_source -> water). */
  covers?: string[];
}

export interface BlockDef extends BaseDef {
  kind: "block";
  block: string;
  state?: Record<string, string>;
  /** Overrides the model resolved from the blockstate. */
  modelRef?: string;
  /** Item-model tint list, indexed by a face's tintindex. Overrides the block's. */
  tints?: Array<Rgb | null>;
  /** Elements appended to the resolved model, rotated with it. */
  extraElements?: Element[];
  /** Brightness multiplier for multipart connection pieces. */
  connectionShade?: number;
  /** Allow the top-view fallback when the side view is empty. */
  fallback?: boolean;
}

export type BannerSurface = "banner" | "shield";

export interface ModelDef extends BaseDef {
  kind: "model";
  model: Model;
  /** Tints indexed by a face's `tintindex`, used to dye banner cloth. */
  tints?: Array<Rgb | null>;
  /** Base dye colour for generated banners; enables custom pattern layers. */
  bannerColor?: DyeColor;
  /** How banner options apply to this model: banner cloth or a shield banner. */
  bannerSurface?: BannerSurface;
}

export interface RotateDef extends BaseDef {
  kind: "rotate";
  /** Emoji whose render is rotated into this one. */
  from: string;
  angle: "cw" | "ccw";
}

export interface SpriteDef extends BaseDef {
  kind: "sprite";
  /** Layer textures in draw order (layer0 first). */
  textures: string[];
  /** Per-layer tint, indexed like the model's tint indices. */
  tints?: Array<Rgb | null>;
  /** Layer indices whose tint comes from the item's potion contents. */
  potionTintLayers?: number[];
}

export type EmojiDef = BlockDef | ModelDef | RotateDef | SpriteDef;

export interface SkippedBlock {
  block: string;
  reason: string;
}
