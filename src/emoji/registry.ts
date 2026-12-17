import path from "node:path";

import { canonicalState } from "#packs/blockstate";
import type { PackResolver } from "#packs/resolver";

import { directionVariants, explicitModelKeys, modelKey } from "./directions.ts";
import { baseBlockNames, generateBlockEmojis } from "./generate.ts";
import { buildItemEmojis, generateItemEmojis } from "./items.ts";
import { overrideEmojiDefs } from "./overrides.ts";
import { buildPrimaryEmojis } from "./primary.ts";
import type { BlockDef, EmojiDef, SkippedBlock } from "./types.ts";
import { logTopDefs } from "./variants/families.ts";

export interface SelectOptions {
  /** Use only the primary emoji per block. */
  primary?: boolean;
  /** Also include the distinct item sprite emojis. */
  items?: boolean;
  /** Name globs; a definition matching any of them is kept. */
  only?: string[];
  /** Name globs; a definition matching any of them is dropped. */
  exclude?: string[];
}

function matchesAny(name: string, patterns: string[]): boolean {
  return patterns.some(pattern => path.matchesGlob(name, pattern));
}

export class EmojiRegistry {
  private readonly byName = new Map<string, EmojiDef>();

  constructor(
    readonly emojis: EmojiDef[],
    readonly skipped: SkippedBlock[],
    readonly primaryEmojis: ReadonlyMap<string, string> = new Map(),
    readonly itemEmojis: ReadonlyMap<string, string> = new Map(),
  ) {
    for (const def of emojis) {
      if (this.byName.has(def.name)) throw new Error(`duplicate emoji name: ${def.name}`);
      this.byName.set(def.name, def);
    }
  }

  get(name: string): EmojiDef | undefined {
    return this.byName.get(name);
  }

  /** The representative emoji name for a block id, when one exists. */
  primaryEmoji(block: string): string | undefined {
    return this.primaryEmojis.get(block);
  }

  /** The emoji name for an item id, when one exists. */
  itemEmoji(item: string): string | undefined {
    return this.itemEmojis.get(item);
  }

  private defsFor(names: Iterable<string>): EmojiDef[] {
    const seen = new Set<string>();
    const defs: EmojiDef[] = [];
    for (const name of names) {
      if (seen.has(name)) continue;
      const def = this.byName.get(name);
      if (!def) continue;
      seen.add(name);
      defs.push(def);
    }
    return defs;
  }

  /** One definition per distinct primary emoji, in block-id order. */
  primaryDefs(): EmojiDef[] {
    return this.defsFor(this.primaryEmojis.values());
  }

  /** One definition per distinct item sprite emoji, in item-id order. */
  itemDefs(): EmojiDef[] {
    return this.defsFor(this.itemEmojis.values());
  }

  select(options: SelectOptions = {}): EmojiDef[] {
    let selected = options.primary ? this.primaryDefs() : this.emojis;
    if (options.items) {
      const seen = new Set(selected.map(def => def.name));
      selected = [...selected, ...this.itemDefs().filter(def => !seen.has(def.name))];
    }
    if (options.only?.length) selected = selected.filter(def => matchesAny(def.name, options.only as string[]));
    if (options.exclude?.length) {
      selected = selected.filter(def => !matchesAny(def.name, options.exclude as string[]));
    }
    return selected;
  }
}

/** Explicit definitions win on name collisions; generated blocks fill the rest. */
export function buildEmojiRegistry(resolver: PackResolver): EmojiRegistry {
  const overrides = overrideEmojiDefs(resolver);
  const generated = generateBlockEmojis(resolver);
  const overrideNames = new Set(overrides.map(def => def.name));
  const bases = generated.defs.filter((def): def is BlockDef => def.kind === "block" && !overrideNames.has(def.name));

  // A base emoji that picks the same model as an explicit definition is redundant.
  const overrideModels = explicitModelKeys(resolver, overrides);
  const keptBases = bases.filter(base => {
    const blockstate = resolver.blockstate(base.block);
    const state = base.state ?? (blockstate ? canonicalState(blockstate) : {});
    const key = modelKey(resolver, base.block, state);
    return !key || !overrideModels.has(`${base.block}|${key}`);
  });

  const variants = directionVariants(bases, resolver, overrides);

  // Directional blocks are represented by their named directions, not a plain base.
  const directionalBlocks = new Set(variants.map(def => def.block));
  for (const def of overrides) {
    if (def.kind !== "block") continue;
    const state = def.state;
    if (state && (state.facing !== undefined || state.face !== undefined || state.orientation !== undefined)) {
      directionalBlocks.add(def.block);
    }
  }

  const blocks = baseBlockNames(resolver);
  const extra = [
    ...keptBases.filter(def => !directionalBlocks.has(def.block)),
    ...variants,
    ...logTopDefs(blocks),
  ].filter(def => !overrideNames.has(def.name));

  const blockEmojis: EmojiDef[] = [...overrides, ...extra];
  const items = generateItemEmojis(resolver, new Set(blockEmojis.map(def => def.name)), new Set(blocks));

  // A block reported as ungeneratable is not skipped if an explicit emoji covers it.
  const allBlocks = new Set(blocks);
  const covered = new Set<string>();
  for (const def of [...blockEmojis, ...items.defs]) {
    if (def.kind === "block") covered.add(def.block);
    if (allBlocks.has(def.name)) covered.add(def.name);
    for (const block of def.covers ?? []) covered.add(block);
  }
  const skipped = generated.skipped.filter(skip => !covered.has(skip.block));

  // One alphabetical order for every emoji, so a block's views stay adjacent
  // whether they were authored or generated.
  const emojis = [...blockEmojis, ...items.defs].toSorted((a, b) => a.name.localeCompare(b.name));
  const primaryEmojis = buildPrimaryEmojis(blocks, emojis);
  const modelNames = new Set(emojis.filter(def => def.kind === "model").map(def => def.name));
  const itemEmojis = buildItemEmojis(items.items, items.sprites, primaryEmojis, modelNames);
  return new EmojiRegistry(emojis, skipped, primaryEmojis, itemEmojis);
}
