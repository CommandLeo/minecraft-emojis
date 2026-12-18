import type { PackStack } from "./package.ts";

export type Vec3 = [number, number, number];
export type Vec4 = [number, number, number, number];
export type Dir = "down" | "up" | "north" | "south" | "west" | "east";

/** Horizontal face directions in the order blockstate properties use them. */
export const HORIZONTAL_DIRS = ["east", "west", "north", "south"] as const satisfies readonly Dir[];

export interface FaceDef {
  uv?: Vec4;
  texture: string | { sprite?: string };
  rotation?: number;
  tintindex?: number;
  cullface?: string;
}

export interface ElementRotation {
  axis: "x" | "y" | "z";
  angle: number;
  origin?: Vec3;
  rescale?: boolean;
}

export interface Element {
  from: Vec3;
  to: Vec3;
  rotation?: ElementRotation;
  shade?: boolean;
  faces?: Partial<Record<Dir, FaceDef>>;
}

export interface Model {
  textures: Record<string, string | { sprite?: string }>;
  elements?: Element[];
  texture_size?: [number, number];
  /** Display context name ("gui", "ground", ...) -> transform. */
  display?: Record<string, DisplayTransform>;
  /** Vanilla `gui_light`: "side" shades faces, "front" is flat. */
  gui_light?: "front" | "side";
}

/** One `display` entry, already filled with vanilla's defaults. */
export interface DisplayTransform {
  rotation: Vec3;
  translation: Vec3;
  scale: Vec3;
}

interface RawDisplay {
  rotation?: number[];
  translation?: number[];
  scale?: number[];
}

interface RawModel extends Omit<Model, "textures" | "display" | "gui_light"> {
  parent?: string;
  textures?: Record<string, string | { sprite?: string }>;
  display?: Record<string, RawDisplay>;
  gui_light?: string;
}

export class ModelNotFoundError extends Error {}

/** Resolves a model ref ("block/x", "minecraft:block/x", bare "x") to a models/ path. */
function modelPath(ref: string): string {
  let path = ref.includes(":") ? ref.slice(ref.indexOf(":") + 1) : ref;
  if (!path.includes("/")) path = `block/${path}`;
  return path;
}

export function loadModel(stack: PackStack, ref: string, cache: Map<string, Model>, depth = 0): Model {
  const path = modelPath(ref);
  const cached = cache.get(path);
  if (cached) return cached;

  // shortcut: a fixed depth cap catches cyclic parents; raise it if a real pack
  // ever chains more than 16 parents.
  if (depth > 16) throw new Error(`model parent chain too deep or cyclic: ${path}`);

  const raw = stack.json<RawModel>(`models/${path}.json`);
  if (!raw) throw new ModelNotFoundError(`model not found: ${path}`);

  let model: Model = {
    textures: raw.textures ?? {},
    elements: raw.elements,
    texture_size: raw.texture_size,
    display: parseDisplay(raw.display),
    gui_light: raw.gui_light === "front" || raw.gui_light === "side" ? raw.gui_light : undefined,
  };

  if (raw.parent) {
    const parent = loadModel(stack, raw.parent, cache, depth + 1);
    model = {
      textures: { ...parent.textures, ...model.textures },
      elements: model.elements ?? parent.elements,
      texture_size: model.texture_size ?? parent.texture_size,
      // A child display entry replaces the parent's entry as a whole.
      display: model.display ? { ...parent.display, ...model.display } : parent.display,
      gui_light: model.gui_light ?? parent.gui_light,
    };
  }

  cache.set(path, model);
  return model;
}

function vector(value: number[] | undefined, fallback: Vec3): Vec3 {
  if (!value || value.length !== 3) return fallback;
  return [value[0] as number, value[1] as number, value[2] as number];
}

function parseDisplay(raw: Record<string, RawDisplay> | undefined): Record<string, DisplayTransform> | undefined {
  if (!raw) return undefined;
  const result: Record<string, DisplayTransform> = {};
  for (const [context, transform] of Object.entries(raw)) {
    result[context] = {
      rotation: vector(transform.rotation, [0, 0, 0]),
      // JSON translation is in 1/16 block units, so 2.5 shifts a 16-unit icon by 2.5.
      translation: vector(transform.translation, [0, 0, 0]),
      scale: vector(transform.scale, [1, 1, 1]),
    };
  }
  return result;
}

/** Resolves "#key" chains and {sprite} objects down to a concrete texture ref ("block/x"). */
export function resolveTextureRef(model: Model, ref: string | { sprite?: string }, depth = 0): string | null {
  if (depth > 16 || ref == null) return null;
  const candidate = typeof ref === "string" ? ref : ref.sprite;
  if (!candidate) return null;
  if (candidate.startsWith("#")) {
    const next = model.textures[candidate.slice(1)];
    return next === undefined ? null : resolveTextureRef(model, next, depth + 1);
  }
  // A few vanilla models use a bare texture key ("all") instead of "#all".
  if (Object.hasOwn(model.textures, candidate)) {
    return resolveTextureRef(model, model.textures[candidate]!, depth + 1);
  }
  return candidate.replace(/^minecraft:/, "");
}
