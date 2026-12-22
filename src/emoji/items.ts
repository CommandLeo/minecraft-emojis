import { isGenerated, layerTextures, selectItemNodes, type ItemModelDefinition } from "#packs/item-model";
import type { PackResolver } from "#packs/resolver";
import { potionTintLayers } from "#packs/tint";

import { isRailBlock } from "./policy.ts";
import type { SpriteDef } from "./types.ts";

export interface ItemGenerateResult {
  /** Every vanilla item id. */
  items: string[];
  /** Item id -> item emoji name, for items with a flat inventory texture. */
  sprites: Map<string, string>;
  defs: SpriteDef[];
}

function baseItemNames(resolver: PackResolver): string[] {
  return resolver.stack.baseAssetNames("items");
}

/**
 * One sprite emoji per item with a flat inventory texture. Items that also name
 * a block get an `_item` suffix so the sprite never stands in for the block.
 */
export function generateItemEmojis(
  resolver: PackResolver,
  taken: ReadonlySet<string>,
  blocks: ReadonlySet<string> = new Set(),
): ItemGenerateResult {
  const items = baseItemNames(resolver);
  const used = new Set(taken);
  const sprites = new Map<string, string>();
  const defs: SpriteDef[] = [];

  for (const item of items) {
    // Rail item icons reuse the straight rail top view instead of adding a sprite.
    if (isRailBlock(item)) continue;
    const definition = resolver.stack.json<ItemModelDefinition>(`items/${item}.json`);
    // A GUI case may be 3D; keep walking every branch so a flat fallback still
    // becomes a sprite.
    const node = selectItemNodes(definition?.model, [], true).find(
      candidate => candidate.kind === "model" && isGenerated(resolver.stack, candidate.ref),
    );
    if (node?.kind !== "model") continue;
    const textures = layerTextures(resolver.stack, node.ref);
    if (textures.length === 0) continue;

    const blockItem = blocks.has(item);
    let name = blockItem ? `${item}_item` : item;
    while (used.has(name)) name = `${name}_item`;
    used.add(name);

    const def: SpriteDef = { name, kind: "sprite", textures };
    // A block with no geometry of its own is still represented by its item sprite.
    if (blockItem) def.covers = [item];
    if (Array.isArray(node.tints)) def.tints = node.tints.map(tint => resolver.tintSource(tint));
    const potionLayers = potionTintLayers(node.tints);
    if (potionLayers) def.potionTintLayers = potionLayers;
    defs.push(def);
    sprites.set(item, name);
  }

  return { items, sprites, defs };
}

/** Item id -> emoji name. Sprites win over a block primary, which wins over a same-named model. */
export function buildItemEmojis(
  items: readonly string[],
  sprites: ReadonlyMap<string, string>,
  blockPrimary: ReadonlyMap<string, string>,
  modelNames: ReadonlySet<string> = new Set(),
): Map<string, string> {
  const result = new Map<string, string>();
  for (const item of items) {
    const name = sprites.get(item) ?? blockPrimary.get(item) ?? (modelNames.has(item) ? item : undefined);
    if (name) result.set(item, name);
  }
  return result;
}
