import { describe, expect, test } from "bun:test";

import { renderEmoji, type RenderedImage } from "#emoji/render";
import { dustDefs } from "#emoji/specials/dust";
import { inlinePackFiles } from "#packs/inline";
import { PackStack, type PackInfo } from "#packs/package";
import { redstoneDustPack } from "#packs/redstone-dust";
import { PackResolver } from "#packs/resolver";

function dust(name: string) {
  const def = dustDefs(resolver).find(candidate => candidate.name === name);
  if (!def || def.kind !== "block") throw new Error(`missing dust def: ${name}`);
  return def;
}

if (redstoneDustPack.source.kind !== "inline") throw new Error("redstone-dust must be an inline pack");
const pack: PackInfo = {
  name: redstoneDustPack.name,
  path: `inline:${redstoneDustPack.name}`,
  files: inlinePackFiles(redstoneDustPack.source),
  source: "inline",
  base: false,
  disable: [],
};
const resolver = new PackResolver(new PackStack([pack]));

function render(name: string): RenderedImage {
  return renderEmoji(dust(name), { resolver, getEmoji: () => undefined }, { size: 32 });
}

function opaqueColors(image: RenderedImage): Set<string> {
  const colors = new Set<string>();
  for (let index = 0; index < image.data.data.length; index += 4) {
    const alpha = image.data.data[index + 3];
    if (alpha === 0) continue;
    colors.add(`${image.data.data[index]},${image.data.data[index + 1]},${image.data.data[index + 2]},${alpha}`);
  }
  return colors;
}

function bounds(image: RenderedImage): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (image.data.data[(y * image.width + x) * 4 + 3] === 0) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  return { minX, maxX, minY, maxY };
}

describe("inline redstone dust", () => {
  test("is a named inline pack with its blockstate, model and texture", () => {
    expect(redstoneDustPack.name).toBe("redstone-dust");
    if (redstoneDustPack.source.kind !== "inline") throw new Error("expected inline source");
    const files = inlinePackFiles(redstoneDustPack.source);
    expect(files.list("blockstates")).toEqual(["redstone_wire.json"]);
    expect(files.list("models/block")).toEqual(["inline_redstone_dust.json"]);
    expect(files.read("textures/block/inline_redstone_dust.png")).not.toBeNull();
    expect(files.meta()?.description).toContain("inline");
  });

  test("keeps vanilla power 0 and 15 colors and the thicker 3/16 line", () => {
    expect(dust("redstone_dust_off").tints).toEqual([[76, 0, 0]]);
    expect(dust("redstone_dust_on").tints).toEqual([[255, 50, 0]]);
    expect(dust("redstone_dust_off_top").tints).toEqual([[76, 0, 0]]);
    expect(dust("redstone_dust_on_top").tints).toEqual([[255, 50, 0]]);

    const off = render("redstone_dust_off");
    const on = render("redstone_dust_on");
    expect(bounds(off)).toEqual({ minX: 0, maxX: 31, minY: 26, maxY: 31 });
    expect(bounds(on)).toEqual({ minX: 0, maxX: 31, minY: 26, maxY: 31 });
    expect(opaqueColors(off)).toContain("76,0,0,255");
    expect(opaqueColors(on)).toContain("254,50,0,255");

    const offTop = render("redstone_dust_off_top");
    const onTop = render("redstone_dust_on_top");
    // Top view is just the line: no Fancy Dust power indicator number.
    expect(bounds(offTop)).toEqual({ minX: 0, maxX: 31, minY: 12, maxY: 19 });
    expect(bounds(onTop)).toEqual({ minX: 0, maxX: 31, minY: 12, maxY: 19 });
    expect(opaqueColors(offTop)).toContain("76,0,0,255");
    expect(opaqueColors(onTop)).toContain("254,50,0,255");
  });

  test("only emits side views when the resolved model has side geometry", () => {
    expect(dustDefs(new PackResolver(new PackStack([]))).map(def => def.name)).toEqual([
      "redstone_dust_off_top",
      "redstone_dust_on_top",
    ]);
    expect(dustDefs(resolver).map(def => def.name)).toEqual([
      "redstone_dust_off",
      "redstone_dust_on",
      "redstone_dust_off_top",
      "redstone_dust_on_top",
    ]);
  });
});
