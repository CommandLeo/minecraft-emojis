import { premultipliedToRgba, encodeRgba } from "#core/png";
import { composeBannerSurface } from "#emoji/banner-patterns";
import {
  blockParts,
  EmptyRenderError,
  isEmpty,
  renderEmoji,
  type RenderedImage,
  type RenderContext,
  type RenderOptions,
} from "#emoji/render";
import type { Tex } from "#packs/texture";
import { projectParts, type Part } from "#render/project";

import { partTransform, specialDisplay, type InventoryIcon } from "./icons.ts";

function renderGuiParts(parts: Part[], context: RenderContext, name: string, options: RenderOptions): RenderedImage {
  const getTexture = (ref: string, tint: [number, number, number] | null) =>
    tint ? context.resolver.tintedTexture(ref, tint) : context.resolver.texture(ref);
  const projection = projectParts(parts, getTexture, {
    size: options.size,
    view: "gui",
    // The GUI pose is lit; flat sprites bypass this path entirely.
    shading: options.shading ?? true,
    fit: true,
  });
  if (isEmpty(projection)) throw new EmptyRenderError(name);
  const data = premultipliedToRgba(projection.data, options.size, options.size);
  return {
    png: encodeRgba(data),
    data,
    width: options.size,
    height: options.size,
    view: "gui",
  };
}

/**
 * Renders one inventory icon. Flat items reuse the sprite compositor; 3D items
 * are projected after their item-model display pose; special-renderer items
 * reuse the matching hand-built emoji model with the base model's GUI pose.
 */
export function renderInventoryIcon(
  icon: InventoryIcon,
  context: RenderContext,
  options: RenderOptions,
): RenderedImage {
  if (options.tint !== undefined && icon.kind !== "sprite") {
    throw new Error(`inventory icon ${icon.item}: tint requires a potion-tinted item sprite`);
  }
  const wantsBanner = options.bannerPatterns !== undefined || options.bannerColor !== undefined;
  if (wantsBanner && icon.kind !== "special") {
    throw new Error(`inventory icon ${icon.item}: bannerPatterns/bannerColor requires a banner or shield icon`);
  }
  if (icon.kind === "sprite") {
    const image = renderEmoji(
      {
        name: icon.item,
        kind: "sprite",
        textures: icon.textures,
        tints: icon.tints,
        potionTintLayers: icon.potionTintLayers,
      },
      context,
      options,
    );
    return { ...image, view: "gui" };
  }

  if (icon.kind === "special") {
    const def = context.getEmoji(icon.emoji);
    if (!def) throw new Error(`inventory icon ${icon.item}: unknown emoji ${icon.emoji}`);
    let textureOverrides: Record<string, Tex> | undefined;
    if (wantsBanner) {
      if (def.kind !== "model" || !def.bannerSurface) {
        throw new Error(`inventory icon ${icon.item}: bannerPatterns/bannerColor requires a banner or shield icon`);
      }
      const override = composeBannerSurface(
        context.resolver,
        def.bannerSurface,
        options.bannerColor ?? def.bannerColor,
        options.bannerPatterns,
      );
      if (override) textureOverrides = { [override.ref]: override.texture };
    }
    if (def.kind === "sprite") {
      const image = renderEmoji(def, context, options);
      return { ...image, view: "gui" };
    }
    if (def.kind === "rotate") {
      throw new Error(`inventory icon ${icon.item}: cannot pose rotated emoji ${icon.emoji} in GUI view`);
    }
    // Hand-built special models are already y-up; drop the base pose's Z roll.
    const display = specialDisplay(icon.display);
    const transform = partTransform([], display);
    const parts: Part[] =
      def.kind === "model"
        ? [{ model: def.model, tints: def.tints, transform, light: icon.light, textureOverrides }]
        : blockParts(def, context.resolver).map(part => ({ ...part, transform, light: icon.light }));
    return renderGuiParts(parts, context, icon.item, options);
  }

  const parts: Part[] = icon.parts.map(part => ({
    model: part.model,
    transform: part.transform,
    tints: part.tints,
    light: part.light,
  }));
  return renderGuiParts(parts, context, icon.item, options);
}
