import {
  isGenerated,
  layerTextures,
  selectItemNodes,
  type ItemModelDefinition,
  type RawTransformation,
  type SelectedItemModel,
  type SelectedItemSpecial,
} from "#packs/item-model";
import type { DisplayTransform, Model } from "#packs/model";
import { isPackName } from "#packs/package";
import type { PackResolver } from "#packs/resolver";
import { potionTintLayers, type Rgb } from "#packs/tint";
import { affineMul, IDENTITY_AFFINE, matMul, quatMatrix, rotationXYZ, scaleMatrix, type Affine } from "#render/math";

export interface InventoryPart {
  /** Model ref, kept for `inspect-item`. */
  ref?: string;
  model: Model;
  /** Block space (0..16) -> camera space, including the model's GUI display. */
  transform: Affine;
  tints?: Array<Rgb | null>;
  light: "front" | "side";
}

export type InventoryIcon =
  | {
      item: string;
      kind: "sprite";
      textures: string[];
      tints?: Array<Rgb | null>;
      potionTintLayers?: number[];
    }
  | { item: string; kind: "model"; parts: InventoryPart[] }
  | { item: string; kind: "special"; emoji: string; display: DisplayTransform; light: "front" | "side" };

export interface SkippedItem {
  item: string;
  reason: string;
}

export interface InventoryResult {
  /** Every vanilla item id. */
  items: string[];
  icons: InventoryIcon[];
  skipped: SkippedItem[];
}

/** Fallback pose for special models whose base does not define one. */
const DEFAULT_GUI_DISPLAY: DisplayTransform = {
  rotation: [30, 225, 0],
  translation: [0, 0, 0],
  scale: [0.625, 0.625, 0.625],
};

const IDENTITY_DISPLAY: DisplayTransform = {
  rotation: [0, 0, 0],
  translation: [0, 0, 0],
  scale: [1, 1, 1],
};

function rawAffine(raw: RawTransformation): Affine {
  const translation = raw.translation ?? [0, 0, 0];
  const scale = raw.scale ?? [1, 1, 1];
  const matrix = matMul(
    quatMatrix(raw.left_rotation ?? [0, 0, 0, 1]),
    matMul(scaleMatrix([scale[0] ?? 1, scale[1] ?? 1, scale[2] ?? 1]), quatMatrix(raw.right_rotation ?? [0, 0, 0, 1])),
  );
  // Item-model translations are in blocks; our model space is 16 units.
  return {
    matrix,
    translation: [(translation[0] ?? 0) * 16, (translation[1] ?? 0) * 16, (translation[2] ?? 0) * 16],
  };
}

function chainAffine(chain: RawTransformation[]): Affine {
  let result = IDENTITY_AFFINE;
  for (const raw of chain) result = affineMul(result, rawAffine(raw));
  return result;
}

function displayAffine(display: DisplayTransform): Affine {
  return {
    matrix: matMul(rotationXYZ(...display.rotation), scaleMatrix(display.scale)),
    translation: display.translation,
  };
}

/**
 * Vanilla applies the node transformation, then centers the 0..1 model, then
 * the display pose. This turns that sequence into one block-space transform.
 */
export function partTransform(chain: RawTransformation[], display: DisplayTransform): Affine {
  const node = chainAffine(chain);
  const centered: Affine = {
    matrix: node.matrix,
    translation: [node.translation[0] - 8, node.translation[1] - 8, node.translation[2] - 8],
  };
  return affineMul(displayAffine(display), centered);
}

/**
 * Hand-built special models are already in block-space y-up coordinates. A base
 * pose's 180° Z roll is the entity renderer's y-down correction (the copper
 * golem statue), so drop it instead of rolling the model onto its head. Small
 * GUI tilts (the shield's -5°) are real and stay.
 */
export function specialDisplay(display: DisplayTransform): DisplayTransform {
  if (Math.abs(display.rotation[2]) % 360 !== 180) return display;
  return { ...display, rotation: [display.rotation[0], display.rotation[1], 0] };
}

function tintsOf(
  resolver: PackResolver,
  tints: Array<Record<string, unknown>> | undefined,
): Array<Rgb | null> | undefined {
  return tints?.map(tint => resolver.tintSource(tint));
}

/**
 * Redstone Tweaks ships indicator variants as `block/<name>/no_indicator/...`.
 * Item models point at the indicator version, which the creative inventory does
 * not show; prefer the sibling when the pack provides one.
 */
function indicatorFreeRef(resolver: PackResolver, ref: string): string {
  const normalized = ref.replace(/^minecraft:/, "");
  const match = /^block\/([^/]+)\/(.+)$/.exec(normalized);
  if (!match) return ref;
  const candidate = `block/${match[1]}/no_indicator/${match[2]}`;
  return resolver.stack.json(`models/${candidate}.json`) ? candidate : ref;
}

function itemNames(resolver: PackResolver): string[] {
  return resolver.stack.baseAssetNames("items");
}

/**
 * Builds one icon per vanilla item from its GUI item model. Flat items stay
 * sprites, block models are posed with their own `display.gui`, and special
 * renderer items reuse the matching hand-built emoji model.
 */
export function buildInventoryIcons(
  resolver: PackResolver,
  itemEmojis: ReadonlyMap<string, string> = new Map(),
  options: { items?: readonly string[] } = {},
): InventoryResult {
  const allItems = itemNames(resolver);
  const items = options.items ? options.items.filter(isPackName) : allItems;
  const icons: InventoryIcon[] = [];
  const skipped: SkippedItem[] = [];

  for (const item of items) {
    const definition = resolver.stack.json<ItemModelDefinition>(`items/${item}.json`);
    if (!definition?.model) {
      skipped.push({ item, reason: "no item model" });
      continue;
    }

    try {
      const nodes = selectItemNodes(definition.model);
      const models = nodes.filter((node): node is SelectedItemModel => node.kind === "model");
      const special = nodes.find((node): node is SelectedItemSpecial => node.kind === "special");

      const parts: InventoryPart[] = [];
      for (const node of models) {
        if (isGenerated(resolver.stack, node.ref)) continue;
        const ref = indicatorFreeRef(resolver, node.ref);
        const model = resolver.model(ref);
        if (!model.elements?.length) continue;
        const display = model.display?.gui ?? IDENTITY_DISPLAY;
        parts.push({
          ref,
          model,
          transform: partTransform(node.chain, display),
          tints: tintsOf(resolver, node.tints),
          light: model.gui_light === "front" ? "front" : "side",
        });
      }

      if (parts.length > 0) {
        icons.push({ item, kind: "model", parts });
        continue;
      }

      const sprite = models.find(node => isGenerated(resolver.stack, node.ref));
      if (sprite) {
        const textures = layerTextures(resolver.stack, sprite.ref);
        if (textures.length > 0) {
          icons.push({
            item,
            kind: "sprite",
            textures,
            tints: tintsOf(resolver, sprite.tints),
            potionTintLayers: potionTintLayers(sprite.tints),
          });
          continue;
        }
      }

      if (special) {
        const emoji = itemEmojis.get(item);
        if (!emoji) {
          skipped.push({ item, reason: "special model has no emoji" });
          continue;
        }
        let base: Model | null = null;
        try {
          base = special.base ? resolver.model(special.base) : null;
        } catch {
          // A missing base only costs us its display pose.
        }
        icons.push({
          item,
          kind: "special",
          emoji,
          display: base?.display?.gui ?? DEFAULT_GUI_DISPLAY,
          light: base?.gui_light === "front" ? "front" : "side",
        });
        continue;
      }

      skipped.push({ item, reason: "no renderable model" });
    } catch (error) {
      skipped.push({ item, reason: error instanceof Error ? error.message : "model error" });
    }
  }

  return { items, icons, skipped };
}
