import { describe, expect, test } from "bun:test";

import { bannerDefs } from "#emoji/specials/banner";
import { entityBox, entityUpFaces } from "#emoji/specials/entity-box";
import { noteBlockDefs } from "#emoji/specials/note-block";

import { fixturePack } from "../helpers/fixture-pack.ts";

describe("entity box UVs", () => {
  test("entityUpFaces maps the sides, top and bottom", () => {
    const faces = entityUpFaces(0, 0, [2, 3, 4], "#skin");
    expect(faces.west.uv).toEqual([0, 4, 4, 7]);
    expect(faces.north.uv).toEqual([4, 4, 6, 7]);
    expect(faces.east.uv).toEqual([6, 4, 10, 7]);
    expect(faces.south.uv).toEqual([10, 4, 12, 7]);
    expect(faces.up.uv).toEqual([4, 0, 6, 4]);
    expect(faces.down.uv).toEqual([6, 0, 8, 4]);
  });

  test("entityBox uses the cube layout and honors skip", () => {
    const element = entityBox([0, 0, 0], [2, 3, 4], 0, 0, [2, 3, 4], "#skin", ["east"]);
    expect(element.faces?.down?.uv).toEqual([6, 0, 4, 4]);
    expect(element.faces?.up?.uv).toEqual([8, 4, 6, 0]);
    expect(element.faces?.west?.uv).toEqual([0, 7, 4, 4]);
    expect(element.faces?.north?.uv).toEqual([4, 7, 6, 4]);
    expect(element.faces?.south?.uv).toEqual([10, 7, 12, 4]);
    expect(element.faces?.east).toBeUndefined();
  });
});

describe("pack-dependent specials", () => {
  test("note block aliases need their textures", () => {
    expect(noteBlockDefs(fixturePack().resolver)).toEqual([]);
  });

  test("wall banners mount left on the left side", () => {
    const defs = bannerDefs();
    const xRange = (name: string) => {
      const def = defs.find(candidate => candidate.name === name);
      if (!def || def.kind !== "model") throw new Error(`missing ${name}`);
      const xs = (def.model.elements ?? []).flatMap(element => [element.from[0], element.to[0]]);
      return [Math.min(...xs), Math.max(...xs)];
    };
    expect(xRange("white_wall_banner_left")[1]).toBeLessThan(8);
    expect(xRange("white_wall_banner_right")[0]).toBeGreaterThan(8);
  });
});
