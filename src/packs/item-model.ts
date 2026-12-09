import type { PackStack } from "./package.ts";

/** Item-model `transformation`, in 0..1 block units (translation included). */
export interface RawTransformation {
  translation?: number[];
  left_rotation?: number[];
  scale?: number[];
  right_rotation?: number[];
}

/** The subset of item model definitions used by the sprite and inventory sets. */
export interface ItemModelNode {
  type?: string;
  model?: string | Record<string, unknown>;
  tints?: Array<Record<string, unknown>>;
  transformation?: RawTransformation;
  base?: string;
  property?: string;
  cases?: Array<{ when?: string | string[]; model?: ItemModelNode }>;
  fallback?: ItemModelNode;
  on_false?: ItemModelNode;
  on_true?: ItemModelNode;
  entries?: Array<{ threshold?: number; model?: ItemModelNode }>;
  models?: ItemModelNode[];
}

export interface ItemModelDefinition {
  model?: ItemModelNode;
}

export interface SelectedItemModel {
  kind: "model";
  ref: string;
  tints?: Array<Record<string, unknown>>;
  /** Transformations from the root down to this model, parent first. */
  chain: RawTransformation[];
}

export interface SelectedItemSpecial {
  kind: "special";
  base?: string;
  chain: RawTransformation[];
}

export type SelectedItemNode = SelectedItemModel | SelectedItemSpecial;

interface RawItemModel {
  parent?: string;
  textures?: Record<string, unknown>;
}

function stripNamespace(ref: string): string {
  return ref.replace(/^minecraft:/, "");
}

function withTransformation(chain: RawTransformation[], transformation?: RawTransformation): RawTransformation[] {
  return transformation ? [...chain, transformation] : chain;
}

function isGuiCase(entry: { when?: string | string[] }): boolean {
  return Array.isArray(entry.when) ? entry.when.includes("gui") : entry.when === "gui";
}

function firstSelected(
  candidates: Array<ItemModelNode | undefined>,
  chain: RawTransformation[],
  all: boolean,
): SelectedItemNode[] {
  const result: SelectedItemNode[] = [];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const selected = selectItemNodes(candidate, chain, all);
    if (selected.length === 0) continue;
    result.push(...selected);
    if (!all) break;
  }
  return result;
}

/**
 * Picks the model nodes the GUI uses. Conditions prefer their idle branch,
 * selects prefer the GUI case (then the fallback), and range dispatches prefer
 * the fallback (then the lowest threshold). With `all`, every branch is
 * returned in preference order; the sprite generator uses that to find a flat
 * model anywhere in the tree.
 */
export function selectItemNodes(
  node: ItemModelNode | undefined,
  chain: RawTransformation[] = [],
  all = false,
): SelectedItemNode[] {
  if (!node) return [];
  const next = withTransformation(chain, node.transformation);

  switch (node.type) {
    case "minecraft:model":
      return typeof node.model === "string" ? [{ kind: "model", ref: node.model, tints: node.tints, chain: next }] : [];
    case "minecraft:composite": {
      const result: SelectedItemNode[] = [];
      for (const model of node.models ?? []) result.push(...selectItemNodes(model, next, all));
      return result;
    }
    case "minecraft:select": {
      const cases = node.cases ?? [];
      const gui = cases.find(isGuiCase);
      const candidates = all
        ? [gui?.model, node.fallback, ...cases.filter(entry => entry !== gui).map(entry => entry.model)]
        : [gui?.model, node.fallback, ...cases.map(entry => entry.model)];
      return firstSelected(candidates, next, all);
    }
    case "minecraft:condition":
      return firstSelected([node.on_false, node.on_true], next, all);
    case "minecraft:range_dispatch": {
      const entries = [...(node.entries ?? [])].toSorted((a, b) => (a.threshold ?? 0) - (b.threshold ?? 0));
      return firstSelected([node.fallback, ...entries.map(entry => entry.model)], next, all);
    }
    case "minecraft:special":
      return [{ kind: "special", base: typeof node.base === "string" ? node.base : undefined, chain: next }];
    default:
      return [];
  }
}

/** Raw models from `ref` up to (but not including) `builtin/generated`. */
function* modelChain(stack: PackStack, ref: string): Generator<RawItemModel> {
  let model = stripNamespace(ref);
  for (let depth = 0; depth < 32; depth++) {
    if (model === "builtin/generated") return;
    const raw = stack.json<RawItemModel>(`models/${model}.json`);
    if (!raw) return;
    yield raw;
    if (!raw.parent) return;
    model = stripNamespace(raw.parent);
  }
}

/** True when the model's parent chain reaches `builtin/generated` (a flat sprite). */
export function isGenerated(stack: PackStack, ref: string): boolean {
  if (stripNamespace(ref) === "builtin/generated") return true;
  for (const raw of modelChain(stack, ref)) {
    if (!raw.parent) return false;
    if (stripNamespace(raw.parent) === "builtin/generated") return true;
  }
  return false;
}

/** `layer0`, `layer1`, ... resolved through the model's parent chain. */
export function layerTextures(stack: PackStack, ref: string): string[] {
  const textures: Record<string, unknown> = {};
  for (const raw of modelChain(stack, ref)) {
    // The child's textures win over its parents'.
    for (const [key, value] of Object.entries(raw.textures ?? {})) {
      if (typeof value === "string" && !(key in textures)) textures[key] = value;
    }
  }

  const layers: string[] = [];
  for (let index = 0; textures[`layer${index}`] !== undefined; index++) {
    layers.push(stripNamespace(textures[`layer${index}`] as string));
  }
  return layers;
}
