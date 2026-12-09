import { canonicalState, pickModels, type Blockstate, type ModelPick } from "./blockstate.ts";
import { loadModel, type Model } from "./model.ts";
import { PackStack } from "./package.ts";
import { loadTexture, type Tex } from "./texture.ts";
import { blockTints, resolveTint, type Rgb } from "./tint.ts";

/** Shared, cached view over a pack stack. One resolver per render run. */
export class PackResolver {
  private readonly blockstates = new Map<string, Blockstate | null>();
  private readonly models = new Map<string, Model>();
  private readonly textures = new Map<string, Tex | null>();
  private readonly tinted = new Map<string, Tex | null>();
  private readonly tintLists = new Map<string, Array<Rgb | null>>();

  constructor(readonly stack: PackStack) {}

  blockstate(block: string): Blockstate | null {
    if (this.blockstates.has(block)) return this.blockstates.get(block) ?? null;
    const blockstate = this.stack.json<Blockstate>(`blockstates/${block}.json`);
    this.blockstates.set(block, blockstate);
    return blockstate;
  }

  model(ref: string): Model {
    return loadModel(this.stack, ref, this.models);
  }

  texture(ref: string): Tex | null {
    return loadTexture(this.stack, ref, this.textures);
  }

  pick(block: string, state?: Record<string, string>): ModelPick[] {
    const blockstate = this.blockstate(block);
    if (!blockstate) return [];
    return pickModels(blockstate, state ?? canonicalState(blockstate));
  }

  tints(block: string, state?: Record<string, string>): Array<Rgb | null> {
    const age = Number(state?.age);
    const key = `${block}|${Number.isInteger(age) ? age : ""}`;
    if (!this.tintLists.has(key)) {
      const tintAge = Number.isInteger(age) ? age : undefined;
      this.tintLists.set(key, blockTints(this.stack, block, this.textures, tintAge));
    }
    return this.tintLists.get(key) ?? [];
  }

  /** Resolves a model tint source (constant, biome or numeric default) to its color. */
  tintSource(source: Record<string, unknown>): Rgb | null {
    return resolveTint(this.stack, source, this.textures);
  }

  /** Texture multiplied by a tint; cached because several faces share a texture. */
  tintedTexture(ref: string, tint: Rgb): Tex | null {
    const key = `${ref}|${tint.join(",")}`;
    if (this.tinted.has(key)) return this.tinted.get(key) ?? null;

    const texture = this.texture(ref);
    if (!texture) {
      this.tinted.set(key, null);
      return null;
    }

    const data = new Uint8ClampedArray(texture.data);
    for (let index = 0; index < data.length; index += 4) {
      data[index] = ((data[index] ?? 0) * tint[0]) / 255;
      data[index + 1] = ((data[index + 1] ?? 0) * tint[1]) / 255;
      data[index + 2] = ((data[index + 2] ?? 0) * tint[2]) / 255;
    }
    const result: Tex = { ...texture, data };
    this.tinted.set(key, result);
    return result;
  }
}
