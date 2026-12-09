export interface VariantEntry {
  model: string;
  x?: number;
  y?: number;
  uvlock?: boolean;
  weight?: number;
}

export type Variant = VariantEntry | VariantEntry[];

export interface When {
  OR?: When[];
  AND?: When[];
  [property: string]: unknown;
}

export interface MultipartPart {
  when?: When;
  apply: Variant;
}

export interface Blockstate {
  variants?: Record<string, Variant>;
  multipart?: MultipartPart[];
}

export interface ModelPick {
  model: string;
  x?: number;
  y?: number;
  /** Multipart piece driven by a horizontal connection property. */
  connection?: boolean;
}

/**
 * A small semantic preference table. For every blockstate property, these are
 * the values that read as "the default look" from the south camera. Properties
 * missing here fall back to their first value in the blockstate.
 */
const PREFERRED: Record<string, string[]> = {
  facing: ["south", "north", "east", "west", "up", "down"],
  axis: ["y", "x", "z"],
  half: ["bottom", "lower", "top", "upper"],
  type: ["bottom", "single", "straight", "normal", "top", "double", "sticky"],
  thickness: ["tip", "tip_merge", "frustum", "middle", "base"],
  hinge: ["left", "right"],
  shape: ["straight", "north_south", "east_west", "inner_left", "inner_right", "outer_left", "outer_right"],
  mode: ["compare", "subtract"],
  orientation: ["south_up", "north_up", "east_up", "west_up", "up_south", "up_north", "up_east", "up_west"],
  part: ["foot", "single", "head"],
  face: ["floor", "wall", "ceiling"],
  attachment: ["floor", "single_wall", "double_wall", "ceiling"],
  tilt: ["none", "unstable", "partial", "full"],
  instrument: ["harp"],
  open: ["false"],
  powered: ["false"],
  lit: ["false"],
  triggered: ["false"],
  extended: ["false"],
  in_wall: ["false"],
  waterlogged: ["false"],
  persistent: ["false"],
  locked: ["false"],
  short: ["false"],
  inverted: ["false"],
  crafting: ["false"],
  bottom: ["false"],
  snowy: ["false"],
  conditional: ["false"],
  disarmed: ["false"],
  attached: ["false"],
  occupied: ["false"],
  has_record: ["false"],
  has_book: ["false"],
  has_bottle_0: ["false"],
  has_bottle_1: ["false"],
  has_bottle_2: ["false"],
  eye: ["false"],
  east: ["false", "none", "low", "tall"],
  west: ["false", "none", "low", "tall"],
  north: ["false", "none", "low", "tall"],
  south: ["false", "none", "low", "tall"],
  up: ["false", "none", "low", "tall"],
  down: ["false", "none", "low", "tall"],
  level: ["0", "1"],
  bites: ["0", "1"],
  delay: ["1", "2", "3", "4"],
  power: ["0"],
  distance: ["0", "1"],
  age: ["0", "1"],
  note: ["0"],
  rotation: ["0"],
  stage: ["0"],
  moisture: ["0"],
  charges: ["0"],
  eggs: ["1"],
  hatch: ["0"],
  pickles: ["1"],
  candles: ["1"],
  flower_amount: ["1"],
  segment_amount: ["1"],
  bites_left: ["0"],
  berries: ["false"],
};

function addProperty(properties: Map<string, Set<string>>, key: string, value: string): void {
  let values = properties.get(key);
  if (!values) properties.set(key, (values = new Set()));
  values.add(value);
}

function collectVariantKey(properties: Map<string, Set<string>>, key: string): void {
  for (const pair of key.split(",")) {
    if (!pair) continue; // RT's scaffolding state keys contain stray ",,"
    const index = pair.indexOf("=");
    if (index <= 0) continue;
    addProperty(properties, pair.slice(0, index), pair.slice(index + 1));
  }
}

function collectWhen(properties: Map<string, Set<string>>, when: When | undefined): void {
  if (!when) return;
  if (Array.isArray(when.OR)) {
    for (const child of when.OR) collectWhen(properties, child);
    return;
  }
  if (Array.isArray(when.AND)) {
    for (const child of when.AND) collectWhen(properties, child);
    return;
  }
  for (const [key, value] of Object.entries(when)) {
    for (const part of String(value).split("|")) addProperty(properties, key, part);
  }
}

export function propertiesOf(blockstate: Blockstate): Map<string, Set<string>> {
  const properties = new Map<string, Set<string>>();
  if (blockstate.variants) {
    for (const key of Object.keys(blockstate.variants)) collectVariantKey(properties, key);
  }
  if (blockstate.multipart) {
    for (const part of blockstate.multipart) collectWhen(properties, part.when);
  }
  return properties;
}

export function stateKey(state: Record<string, string>): string {
  return Object.keys(state)
    .toSorted()
    .map(key => `${key}=${state[key]}`)
    .join(",");
}

export function canonicalState(blockstate: Blockstate): Record<string, string> {
  const state: Record<string, string> = {};
  for (const [key, values] of propertiesOf(blockstate)) {
    state[key] = canonicalValue(key, values);
  }
  return state;
}

import { HORIZONTAL_DIRS } from "./model.ts";

/** Multipart conditions only mention the "connected" value; the off state is still valid. */
const CONNECTION_KEYS = new Set<string>([...HORIZONTAL_DIRS, "up", "down"]);

function canonicalValue(key: string, values: Set<string>): string {
  const preferred = PREFERRED[key];
  const match = preferred?.find(value => values.has(value));
  if (match) return match;

  if (CONNECTION_KEYS.has(key)) {
    if (values.has("false")) return "false";
    if (values.has("none")) return "none";
    if (values.has("true")) return "false";
    if (values.has("low") || values.has("tall")) return "none";
  }

  return [...values][0] ?? "";
}

function entryOf(variant: Variant): VariantEntry | null {
  const entry = Array.isArray(variant) ? variant[0] : variant;
  return entry?.model ? entry : null;
}

function keySatisfies(key: string, state: Record<string, string>): boolean {
  if (key === "") return true;
  return key.split(",").every(pair => {
    if (!pair) return true;
    const index = pair.indexOf("=");
    if (index <= 0) return true;
    return state[pair.slice(0, index)] === pair.slice(index + 1);
  });
}

function matchesWhen(when: When | undefined, state: Record<string, string>): boolean {
  if (!when) return true;
  if (Array.isArray(when.OR)) return when.OR.some(child => matchesWhen(child, state));
  if (Array.isArray(when.AND)) return when.AND.every(child => matchesWhen(child, state));
  return Object.entries(when).every(([key, value]) => {
    const actual = state[key];
    if (actual === undefined) return false;
    if (typeof value === "boolean") return String(value) === actual;
    return String(value).split("|").includes(actual);
  });
}

function isConnectionWhen(when: When | undefined): boolean {
  if (!when) return false;
  if (Array.isArray(when.OR)) return when.OR.some(isConnectionWhen);
  if (Array.isArray(when.AND)) return when.AND.some(isConnectionWhen);
  return HORIZONTAL_DIRS.some(dir => when[dir] !== undefined);
}

/**
 * Picks the model(s) for a block state. Exact variant keys win; otherwise a key
 * whose pairs are all satisfied is used. Multipart parts are evaluated one by one.
 */
export function pickModels(blockstate: Blockstate, state: Record<string, string>): ModelPick[] {
  if (blockstate.variants) {
    const exact = blockstate.variants[stateKey(state)];
    if (exact) {
      const pick = entryOf(exact);
      return pick ? [{ model: pick.model, x: pick.x, y: pick.y }] : [];
    }
    for (const [key, variant] of Object.entries(blockstate.variants)) {
      if (!keySatisfies(key, state)) continue;
      const pick = entryOf(variant);
      if (pick) return [{ model: pick.model, x: pick.x, y: pick.y }];
    }
    return [];
  }

  if (blockstate.multipart) {
    const picks: ModelPick[] = [];
    for (const part of blockstate.multipart) {
      if (!matchesWhen(part.when, state)) continue;
      const pick = entryOf(part.apply);
      if (pick) {
        picks.push({
          model: pick.model,
          x: pick.x,
          y: pick.y,
          connection: isConnectionWhen(part.when),
        });
      }
    }
    return picks;
  }

  return [];
}

/** Parses a CLI state value such as "facing=east,open=true". */
export function parseState(text: string | undefined): Record<string, string> {
  if (!text) return {};
  const state: Record<string, string> = {};
  for (const pair of text.split(",")) {
    const index = pair.indexOf("=");
    if (index <= 0) continue;
    state[pair.slice(0, index).trim()] = pair.slice(index + 1).trim();
  }
  return state;
}

/** The state encoded by a blockstate's first variant key, when it has variants. */
export function firstVariantState(blockstate: Blockstate): Record<string, string> | undefined {
  const key = Object.keys(blockstate.variants ?? {})[0];
  return key === undefined ? undefined : parseState(key);
}
