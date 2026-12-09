import { canonicalState, firstVariantState, pickModels, propertiesOf, type Blockstate } from "#packs/blockstate";
import { HORIZONTAL_DIRS } from "#packs/model";
import type { PackResolver } from "#packs/resolver";

import { GENERATED_SKIP_BLOCKS, LIT_BLOCKS } from "./policy.ts";
import type { EmojiDef, SkippedBlock } from "./types.ts";

export interface GenerateResult {
  defs: EmojiDef[];
  skipped: SkippedBlock[];
}

/** Blocks whose generated base emoji uses the fully grown stage instead of age 0. */
const MATURE_AGES: Record<string, string> = {
  beetroots: "3",
  carrots: "7",
  melon_stem: "7",
  nether_wart: "3",
  potatoes: "7",
  pumpkin_stem: "7",
  wheat: "7",
};

export function baseBlockNames(resolver: PackResolver): string[] {
  return resolver.stack.baseAssetNames("blockstates");
}

/**
 * The canonical state the generated base emoji uses: mature crop ages, and the
 * center post for walls. `inspect` starts from this so it shows the same block.
 */
export function generatedState(block: string, blockstate: Blockstate): Record<string, string> {
  const state = canonicalState(blockstate);
  // Walls with no connections and up=false render as a plain block; use the
  // center post only until the connected wall variants are worth revisiting.
  if (block.endsWith("_wall")) {
    const properties = propertiesOf(blockstate);
    for (const side of HORIZONTAL_DIRS) {
      if (properties.has(side)) state[side] = "none";
    }
    if (properties.has("up")) state.up = "true";
  }
  // Mature crops and stems are the useful emoji; young stages are tiny sprouts.
  const matureAge = MATURE_AGES[block];
  if (matureAge !== undefined && state.age !== undefined) state.age = matureAge;
  // Campfires show their flame cross only in the lit model.
  if (LIT_BLOCKS.has(block) && state.lit !== undefined) state.lit = "true";
  // Pale moss carpet on a moss block hides its tall side pieces; bottom=true
  // leaves just the flat carpet, matching the moss carpet emoji.
  if (block === "pale_moss_carpet" && state.bottom !== undefined) state.bottom = "true";
  return state;
}

/**
 * Generates one emoji per vanilla block using a canonical state. Blocks with no
 * block-model geometry (block entities, fluids, air) are reported and left to
 * explicit specials.
 */
export function generateBlockEmojis(resolver: PackResolver): GenerateResult {
  const defs: EmojiDef[] = [];
  const skipped: SkippedBlock[] = [];

  for (const block of baseBlockNames(resolver)) {
    // Blocks drawn by explicit specials do not get a generated base.
    if (GENERATED_SKIP_BLOCKS.has(block)) continue;
    const blockstate = resolver.blockstate(block);
    if (!blockstate) {
      skipped.push({ block, reason: "no blockstate" });
      continue;
    }

    let state = generatedState(block, blockstate);
    let picks = pickModels(blockstate, state);

    if (picks.length === 0) {
      // Fall back to the first variant key when the preferred values do not
      // cover every property (packs occasionally add properties).
      const fallback = firstVariantState(blockstate);
      if (fallback) {
        state = fallback;
        picks = pickModels(blockstate, state);
      }
    }

    if (picks.length === 0) {
      skipped.push({ block, reason: "no variant matches a canonical state" });
      continue;
    }

    let hasGeometry = false;
    try {
      for (const pick of picks) {
        const model = resolver.model(pick.model);
        if (model.elements?.length) {
          hasGeometry = true;
          break;
        }
      }
    } catch (error) {
      skipped.push({ block, reason: error instanceof Error ? error.message : "model error" });
      continue;
    }

    if (!hasGeometry) {
      skipped.push({ block, reason: "no block-model geometry" });
      continue;
    }

    defs.push({
      name: block,
      kind: "block",
      block,
      state,
      view: "south",
      fallback: true,
    });
  }

  return { defs, skipped };
}
