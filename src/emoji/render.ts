import type { DyeColor } from "#core/config";
import { parseColor, rotateImage } from "#core/image";
import { encodeRgba, premultipliedToRgba, type RgbaImage } from "#core/png";
import type { PackResolver } from "#packs/resolver";
import type { Tex } from "#packs/texture";
import type { View } from "#render/math";
import { projectParts, type Part, type Projection } from "#render/project";

import { composeBannerSurface, type BannerPatternLayer } from "./banner-patterns.ts";
import type { EmojiDef } from "./types.ts";

export interface RenderOptions {
  size: number;
  shading?: boolean;
  /** Overrides item layers tinted by potion contents (#rgb or #rrggbb). */
  tint?: string;
  /** Overlays pattern layers on a generated banner or shield in order. */
  bannerPatterns?: readonly BannerPatternLayer[];
  /** Overrides the banner base colour, or sets the banner colour on a shield. */
  bannerColor?: DyeColor;
}

export interface RenderedImage {
  png: Buffer;
  /** Straight-alpha pixels, already decoded, so sheets avoid a PNG round trip. */
  data: RgbaImage;
  width: number;
  height: number;
  view: View;
}

export interface RenderContext {
  resolver: PackResolver;
  getEmoji(name: string): EmojiDef | undefined;
}

export class EmptyRenderError extends Error {
  constructor(readonly subject: string) {
    super(`${subject} renders empty`);
  }
}

export function isEmpty(projection: Projection): boolean {
  for (let index = 3; index < projection.data.length; index += 4) {
    if ((projection.data[index] ?? 0) > 0) return false;
  }
  return true;
}

export function blockParts(def: Extract<EmojiDef, { kind: "block" }>, resolver: PackResolver): Part[] {
  const picks = resolver.pick(def.block, def.state);
  if (picks.length === 0) {
    throw new Error(`emoji ${def.name}: no variant for ${def.block} ${JSON.stringify(def.state ?? {})}`);
  }

  const modelFor = (ref: string, fallback: string) => {
    if (!ref) return resolver.model(fallback);
    try {
      return resolver.model(ref);
    } catch {
      // A pack-specific modelRef (3D Rails, Redstone Tweaks) may be missing when
      // the optional pack is skipped; fall back to the blockstate's own model.
      return resolver.model(fallback);
    }
  };

  const tints = def.tints ?? resolver.tints(def.block, def.state);
  return picks.map(pick => {
    const base = def.modelRef ? modelFor(def.modelRef, pick.model) : resolver.model(pick.model);
    const model = def.extraElements ? { ...base, elements: [...(base.elements ?? []), ...def.extraElements] } : base;
    return {
      model,
      x: pick.x,
      y: pick.y,
      shade: def.connectionShade && pick.connection ? def.connectionShade : undefined,
      tint: def.tint ?? null,
      tints,
    };
  });
}

function renderAt(parts: Part[], resolver: PackResolver, view: View, options: RenderOptions): Projection {
  const getTexture = (ref: string, tint: [number, number, number] | null) =>
    tint ? resolver.tintedTexture(ref, tint) : resolver.texture(ref);
  return projectParts(parts, getTexture, {
    size: options.size,
    view,
    shading: options.shading,
  });
}

function renderParts(def: EmojiDef, parts: Part[], context: RenderContext, options: RenderOptions): RenderedImage {
  let view = def.view ?? "south";
  let projection = renderAt(parts, context.resolver, view, options);

  // Flat models (lily pads, stems, rails without 3D geometry) are invisible from
  // the side; generated base emojis fall back to a top view. Directional
  // variants and explicit overrides lock the view.
  if (def.kind === "block" && def.fallback && isEmpty(projection)) {
    const top = renderAt(parts, context.resolver, "top", options);
    if (!isEmpty(top)) {
      projection = top;
      view = "top";
    }
  }

  if (isEmpty(projection)) throw new EmptyRenderError(def.name);

  const data = premultipliedToRgba(projection.data, options.size, options.size);
  return {
    png: encodeRgba(data),
    data,
    width: options.size,
    height: options.size,
    view,
  };
}

/**
 * Flat item icon: layers are sampled nearest-neighbour into a square canvas and
 * composited source-over (straight alpha in, straight alpha out).
 */
function spriteImage(
  def: Extract<EmojiDef, { kind: "sprite" }>,
  resolver: PackResolver,
  options: RenderOptions,
  override: [number, number, number] | null,
): RenderedImage {
  const { size } = options;
  const layers: Tex[] = [];
  for (const [index, ref] of def.textures.entries()) {
    const tint = override && def.potionTintLayers?.includes(index) ? override : (def.tints?.[index] ?? null);
    const texture = tint ? resolver.tintedTexture(ref, tint) : resolver.texture(ref);
    if (texture) layers.push(texture);
  }
  if (layers.length === 0) throw new EmptyRenderError(def.name);

  const data = new Uint8ClampedArray(size * size * 4);
  let visible = false;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const layer of layers) {
        const sx = Math.min(layer.w - 1, Math.floor((x * layer.w) / size));
        const sy = Math.min(layer.h - 1, Math.floor((y * layer.h) / size));
        const source = (sy * layer.w + sx) * 4;
        const alpha = (layer.data[source + 3] ?? 0) / 255;
        if (alpha === 0) continue;
        const keep = 1 - alpha;
        r = (layer.data[source] ?? 0) * alpha + r * keep;
        g = (layer.data[source + 1] ?? 0) * alpha + g * keep;
        b = (layer.data[source + 2] ?? 0) * alpha + b * keep;
        a = alpha + a * keep;
      }
      if (a === 0) continue;
      visible = true;
      const destination = (y * size + x) * 4;
      data[destination] = Math.round(r / a);
      data[destination + 1] = Math.round(g / a);
      data[destination + 2] = Math.round(b / a);
      data[destination + 3] = Math.round(a * 255);
    }
  }
  if (!visible) throw new EmptyRenderError(def.name);

  const image: RgbaImage = { width: size, height: size, data };
  return {
    png: encodeRgba(image),
    data: image,
    width: size,
    height: size,
    view: def.view ?? "south",
  };
}

function rotateRendered(source: RenderedImage, angle: "cw" | "ccw"): RenderedImage {
  const image = rotateImage(source.data, angle);
  return {
    png: encodeRgba(image),
    data: image,
    width: image.width,
    height: image.height,
    view: source.view,
  };
}

export function renderEmoji(def: EmojiDef, context: RenderContext, options: RenderOptions, depth = 0): RenderedImage {
  if (depth > 8) throw new Error(`emoji ${def.name}: rotation chain too deep`);
  let override: [number, number, number] | null = null;
  if (options.tint !== undefined) {
    if (def.kind !== "sprite" || !def.potionTintLayers?.length) {
      throw new Error(`emoji ${def.name}: tint requires a potion-tinted item sprite`);
    }
    override = parseColor(options.tint);
  }
  let bannerOverride: { ref: string; texture: Tex } | undefined;
  if (options.bannerPatterns !== undefined || options.bannerColor !== undefined) {
    if (def.kind !== "model" || !def.bannerSurface) {
      throw new Error(`emoji ${def.name}: bannerPatterns/bannerColor requires a banner or shield model`);
    }
    bannerOverride = composeBannerSurface(
      context.resolver,
      def.bannerSurface,
      options.bannerColor ?? def.bannerColor,
      options.bannerPatterns,
    );
  }

  switch (def.kind) {
    case "sprite":
      return spriteImage(def, context.resolver, options, override);
    case "rotate": {
      const source = context.getEmoji(def.from);
      if (!source) throw new Error(`emoji ${def.name}: unknown rotation source ${def.from}`);
      return rotateRendered(renderEmoji(source, context, options, depth + 1), def.angle);
    }
    case "model":
      return renderParts(
        def,
        [
          {
            model: def.model,
            tint: def.tint ?? null,
            tints: def.tints,
            textureOverrides: bannerOverride ? { [bannerOverride.ref]: bannerOverride.texture } : undefined,
          },
        ],
        context,
        options,
      );
    case "block":
      return renderParts(def, blockParts(def, context.resolver), context, options);
  }
}
