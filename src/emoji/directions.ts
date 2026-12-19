import { canonicalState, propertiesOf, stateKey } from "#packs/blockstate";
import { ModelNotFoundError } from "#packs/model";
import type { PackResolver } from "#packs/resolver";
import { projectParts, type Projection } from "#render/project";

import {
  FRONT_ONLY_BLOCKS,
  FRONT_ONLY_SUFFIXES,
  NO_DIRECTION_BLOCKS,
  NO_DIRECTION_SUFFIXES,
  SIDE_SYMMETRIC_BLOCKS,
  isNoFrontBlock,
  isTopOnlyBlock,
} from "./policy.ts";
import { blockParts, isEmpty } from "./render.ts";
import type { BlockDef, EmojiDef } from "./types.ts";

export interface DirectionCandidate {
  /** Screen direction suffix, such as front, left, up or bottom. */
  suffix: string;
  state: Record<string, string>;
}

function allows(properties: Map<string, Set<string>>, key: string, value: string): boolean {
  return properties.get(key)?.has(value) ?? false;
}

function isFrontOnly(block: string): boolean {
  return FRONT_ONLY_BLOCKS.has(block) || FRONT_ONLY_SUFFIXES.some(suffix => block.endsWith(suffix));
}

function hasNoDirections(block: string): boolean {
  return NO_DIRECTION_BLOCKS.has(block) || NO_DIRECTION_SUFFIXES.some(suffix => block.endsWith(suffix));
}

/**
 * Direction states for a block. The suffix vocabulary follows what the block
 * shows: face-mounted blocks use top/bottom, pointing blocks use up/down, and
 * horizontal blocks use left/right/front. Back is never generated.
 */
export function directionCandidates(
  block: string,
  properties: Map<string, Set<string>>,
  canonical: Record<string, string>,
): DirectionCandidate[] {
  const base = { ...canonical };
  const candidates: DirectionCandidate[] = [];

  if (hasNoDirections(block) || isTopOnlyBlock(block)) return candidates;

  // Buttons, levers and grindstones are mounted on a face.
  if (properties.has("face")) {
    const mount: Array<[suffix: string, face: string, facing: string]> = [
      ["top", "ceiling", "east"],
      ["right", "wall", "west"],
      ["bottom", "floor", "east"],
      ["left", "wall", "east"],
      ["front", "wall", "south"],
    ];
    for (const [suffix, face, facing] of mount) {
      if (allows(properties, "face", face) && allows(properties, "facing", facing)) {
        candidates.push({ suffix, state: { ...base, face, facing } });
        if (block === "lever" && allows(properties, "powered", "true")) {
          candidates.push({ suffix: `${suffix}_on`, state: { ...base, face, facing, powered: "true" } });
        }
      }
    }
    return candidates;
  }

  // Slabs expose their half through `type`.
  if (block.endsWith("_slab")) {
    for (const type of ["bottom", "top"]) {
      if (allows(properties, "type", type)) {
        candidates.push({ suffix: type, state: { ...base, type } });
      }
    }
    return candidates;
  }

  if (!properties.has("facing")) return [];

  if (block.endsWith("_trapdoor")) {
    const trapdoors: Array<[suffix: string, half: string, open: string, facing: string]> = [
      ["top", "top", "false", "north"],
      ["bottom_right", "bottom", "true", "west"],
      ["bottom", "bottom", "false", "north"],
      ["bottom_left", "bottom", "true", "east"],
      ["bottom_front", "bottom", "true", "north"],
    ];
    for (const [suffix, half, open, facing] of trapdoors) {
      if (
        allows(properties, "half", half) &&
        allows(properties, "open", open) &&
        allows(properties, "facing", facing)
      ) {
        candidates.push({ suffix, state: { ...base, half, open, facing } });
      }
    }
    return candidates;
  }

  // A closed door's face is on the opposite side of its facing property.
  if (block.endsWith("_door")) {
    const doors: Array<[suffix: string, half: string, open: string, hinge: string]> = [
      ["bottom_left", "lower", "true", "left"],
      ["bottom_right", "lower", "true", "right"],
      ["bottom_front", "lower", "false", "left"],
      ["top_left", "upper", "true", "left"],
      ["top_right", "upper", "true", "right"],
      ["top_front", "upper", "false", "left"],
    ];
    for (const [suffix, half, open, hinge] of doors) {
      if (
        allows(properties, "half", half) &&
        allows(properties, "open", open) &&
        allows(properties, "hinge", hinge) &&
        allows(properties, "facing", "north")
      ) {
        candidates.push({ suffix, state: { ...base, half, facing: "north", open, hinge } });
      }
    }
    return candidates;
  }

  const sideSymmetric = SIDE_SYMMETRIC_BLOCKS.has(block);
  const vertical = allows(properties, "facing", "up") || allows(properties, "facing", "down");
  const directions: Array<[suffix: string, facing: string]> = vertical
    ? sideSymmetric
      ? [
          ["up", "up"],
          ["side", "east"],
          ["down", "down"],
          ["front", "south"],
        ]
      : [
          ["up", "up"],
          ["right", "east"],
          ["down", "down"],
          ["left", "west"],
          ["front", "south"],
        ]
    : sideSymmetric
      ? [
          ["side", "east"],
          ["front", "south"],
        ]
      : [
          ["left", "west"],
          ["right", "east"],
          ["front", "south"],
        ];

  const stairs = block.endsWith("_stairs");
  const noFront = isNoFrontBlock(block);
  const usable = isFrontOnly(block)
    ? directions.filter(([suffix]) => suffix === "front")
    : noFront
      ? directions.filter(([suffix]) => suffix !== "front")
      : directions;
  for (const [suffix, facing] of usable) {
    if (!allows(properties, "facing", facing)) continue;
    if (stairs) {
      if (allows(properties, "half", "bottom")) {
        candidates.push({ suffix: `bottom_${suffix}`, state: { ...base, facing, half: "bottom" } });
      }
      if (allows(properties, "half", "top")) {
        candidates.push({ suffix: `top_${suffix}`, state: { ...base, facing, half: "top" } });
      }
    } else {
      candidates.push({ suffix, state: { ...base, facing } });
    }
  }

  return candidates;
}

export function modelKey(resolver: PackResolver, block: string, state: Record<string, string>): string | null {
  const picks = resolver.pick(block, state);
  if (picks.length === 0) return null;
  return picks.map(pick => `${pick.model}|${pick.x ?? 0}|${pick.y ?? 0}`).join(";");
}

/** Model keys of every explicit block definition, used to avoid duplicate generated bases. */
export function explicitModelKeys(resolver: PackResolver, overrides: readonly EmojiDef[]): Set<string> {
  const keys = new Set<string>();
  for (const def of overrides) {
    if (def.kind !== "block") continue;
    const state = def.state ?? canonicalState(resolver.blockstate(def.block) ?? {});
    const key = modelKey(resolver, def.block, state);
    if (key) keys.add(`${def.block}|${key}`);
  }
  return keys;
}

const SIDE_SIZE = 32;
/** Minimum centroid shift (px at 32) before a side view counts as attached. */
const SIDE_SHIFT = 2.5;

function projectionAt(
  resolver: PackResolver,
  block: string,
  state: Record<string, string>,
  view: BlockDef["view"] = "south",
  cache?: Map<string, Projection | null>,
): Projection | null {
  const safeView = view ?? "south";
  const key = `${block}|${safeView}|${stateKey(state)}`;
  if (cache?.has(key)) return cache.get(key) ?? null;
  let projection: Projection | null = null;
  if (resolver.pick(block, state).length > 0) {
    try {
      const def: BlockDef = { name: block, kind: "block", block, state, view: safeView };
      const parts = blockParts(def, resolver);
      const getTexture = (ref: string, tint: [number, number, number] | null) =>
        tint ? resolver.tintedTexture(ref, tint) : resolver.texture(ref);
      projection = projectParts(parts, getTexture, { size: SIDE_SIZE, view: safeView });
    } catch (error) {
      if (!(error instanceof ModelNotFoundError)) throw error;
    }
  }
  cache?.set(key, projection);
  return projection;
}

function horizontalOffset(projection: Projection): number | null {
  let weight = 0;
  let moment = 0;
  for (let y = 0; y < SIDE_SIZE; y++) {
    for (let x = 0; x < SIDE_SIZE; x++) {
      const alpha = projection.data[(y * SIDE_SIZE + x) * 4 + 3] ?? 0;
      if (alpha <= 0) continue;
      weight += alpha;
      moment += alpha * x;
    }
  }
  return weight > 0 ? moment / weight - (SIDE_SIZE - 1) / 2 : null;
}

/**
 * Horizontal facing normally names the way the block points. Models attached to
 * a wall place their body on the opposite side, so use the rendered silhouettes
 * to decide which facing belongs under `_left` and `_right`.
 */
export function sideFacings(
  resolver: PackResolver,
  block: string,
  state: Record<string, string>,
  cache?: Map<string, Projection | null>,
): { left: "east" | "west"; right: "east" | "west" } {
  const offset = (facing: "east" | "west") => {
    const projection = projectionAt(resolver, block, { ...state, facing }, "south", cache);
    return projection ? horizontalOffset(projection) : null;
  };
  const east = offset("east");
  const west = offset("west");
  if (east !== null && west !== null && east <= -SIDE_SHIFT && west >= SIDE_SHIFT) {
    return { left: "east", right: "west" };
  }
  return { left: "west", right: "east" };
}

/**
 * Adds `<block>_<direction>` definitions for every rotatable block.
 * Variants that select the same model as an explicit definition are skipped, so
 * existing direction families do not gain duplicates.
 */
export function directionVariants(
  bases: readonly BlockDef[],
  resolver: PackResolver,
  overrides: readonly EmojiDef[],
): BlockDef[] {
  const overrideNames = new Set(overrides.map(def => def.name));
  const overrideModels = explicitModelKeys(resolver, overrides);

  const result: BlockDef[] = [];
  const seen = new Set<string>();
  for (const base of bases) {
    const blockstate = resolver.blockstate(base.block);
    if (!blockstate) continue;
    const properties = propertiesOf(blockstate);
    const canonical = base.state ?? canonicalState(blockstate);
    const candidates = directionCandidates(base.block, properties, canonical);
    const projections = new Map<string, Projection | null>();
    const left = candidates.find(candidate => candidate.suffix === "left");
    const right = candidates.find(candidate => candidate.suffix === "right");
    if (left?.state.facing === "west" && right?.state.facing === "east") {
      const state = { ...left.state };
      delete state.facing;
      if (sideFacings(resolver, base.block, state, projections).left === "east") {
        left.state = { ...left.state, facing: "east" };
        right.state = { ...right.state, facing: "west" };
      }
    }

    for (const candidate of candidates) {
      const name = `${base.name}_${candidate.suffix}`;
      if (overrideNames.has(name)) continue;
      const key = modelKey(resolver, base.block, candidate.state);
      if (!key) continue;
      const globalKey = `${base.block}|${key}`;
      if (overrideModels.has(globalKey) || seen.has(globalKey)) continue;
      const projection = projectionAt(resolver, base.block, candidate.state, base.view, projections);
      if (!projection || isEmpty(projection)) continue;
      const def: BlockDef = { ...base, name, state: candidate.state, fallback: false };
      seen.add(globalKey);
      result.push(def);
    }
  }
  return result;
}
