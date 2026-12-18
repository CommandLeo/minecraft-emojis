import fs from "node:fs";
import path from "node:path";

import type { Command } from "commander";

import { DEFAULT_INVENTORY_SIZE, DEFAULT_SIZE } from "#core/config";
import { formatDuration, printDetail, printStep } from "#core/log";
import { generatedState } from "#emoji/generate";
import { renderEmoji } from "#emoji/render";
import { buildInventoryIcons } from "#inventory/icons";
import { renderInventoryIcon } from "#inventory/render";
import { parseState, pickModels, propertiesOf, firstVariantState, type ModelPick } from "#packs/blockstate";
import { selectItemNodes, type ItemModelDefinition } from "#packs/item-model";
import { resolveTextureRef } from "#packs/model";
import { isPackName } from "#packs/package";
import type { View } from "#render/math";

import { addPackOptions, beginRun, displayPath, openWorkspace, parseSize, type PackCliOptions } from "./shared.ts";

const VIEWS = new Set(["south", "north", "east", "west", "top"]);

interface InspectBlockCliOptions extends PackCliOptions {
  state?: string;
  view?: string;
  size: string;
  out?: string;
  json?: boolean;
}

interface InspectItemCliOptions extends PackCliOptions {
  size: string;
  out?: string;
  json?: boolean;
}

function printJson(options: { json?: boolean }, payload: unknown): boolean {
  if (!options.json) return false;
  console.log(JSON.stringify(payload, null, 2));
  return true;
}

export function registerInspectBlock(program: Command): void {
  const command = addPackOptions(
    program
      .command("inspect-block <block>")
      .description("Show the blockstate, models and textures used for a block")
      .option("--state <k=v,...>", "Override blockstate properties")
      .option("--view <south|north|east|west|top>", "Camera view")
      .option("-s, --size <px>", "Output edge length in pixels", String(DEFAULT_SIZE))
      .option("-o, --out <png>", "Output PNG path")
      .option("--json", "Print JSON"),
  );

  command.action(async (block: string, options: InspectBlockCliOptions) => {
    const started = Date.now();
    const size = parseSize(options.size);
    beginRun(options, `Inspect ${block}`);
    const workspace = await openWorkspace(options, Boolean(options.json));
    try {
      if (!isPackName(block)) {
        throw new Error(`no blockstate for '${block}'`);
      }
      const blockstate = workspace.resolver.blockstate(block);

      // Without overrides, show what the emoji set actually uses (model ref, state, tints).
      const registered =
        !options.state && !options.view
          ? workspace.registry.get(workspace.registry.primaryEmoji(block) ?? "")
          : undefined;
      const emoji = registered?.kind === "block" ? registered : undefined;
      const special = registered && registered.kind !== "block" ? registered : undefined;
      if (!blockstate && !special) throw new Error(`no blockstate for '${block}'`);

      let state: Record<string, string> = {};
      let picks: ModelPick[] = [];
      if (!special && blockstate) {
        state = { ...(emoji?.state ?? generatedState(block, blockstate)), ...parseState(options.state) };
        picks = pickModels(blockstate, state);
        if (picks.length === 0 && !options.state && !emoji) {
          // Mirror the generator's last resort for packs that add properties.
          const fallback = firstVariantState(blockstate);
          if (fallback) {
            state = fallback;
            picks = pickModels(blockstate, state);
          }
        }
        if (picks.length === 0) throw new Error(`no variant matches ${JSON.stringify(state)}`);
      }

      if (options.view && !VIEWS.has(options.view)) {
        throw new Error(`invalid view '${options.view}'; expected south, north, east, west or top`);
      }
      const view = (options.view as View | undefined) ?? undefined;

      const models: string[] = [];
      const textures = new Set<string>();
      const resolveModel = (ref: string, fallback: string) => {
        try {
          return { ref, model: workspace.resolver.model(ref) };
        } catch {
          return { ref: fallback, model: workspace.resolver.model(fallback) };
        }
      };
      for (const pick of picks) {
        const { ref, model } = resolveModel(emoji?.modelRef ?? pick.model, pick.model);
        models.push(ref);
        for (const element of model.elements ?? []) {
          for (const face of Object.values(element.faces ?? {})) {
            const texture = face ? resolveTextureRef(model, face.texture) : null;
            if (texture) textures.add(texture);
          }
        }
      }

      const def = special ??
        emoji ?? {
          name: block,
          kind: "block" as const,
          // With an explicit view, do not silently fall back to the top camera.
          fallback: !options.view,
          block,
          state,
          view,
        };
      const image = renderEmoji(def, workspace.context, { size });
      const output = path.resolve(options.out ?? path.join("out", "inspect", `${block}.png`));
      fs.mkdirSync(path.dirname(output), { recursive: true });
      fs.writeFileSync(output, image.png);

      const payload = {
        minecraft: workspace.setup.mcVersion,
        block,
        emoji: special?.name ?? emoji?.name,
        properties: blockstate
          ? Object.fromEntries([...propertiesOf(blockstate)].map(([key, values]) => [key, [...values]]))
          : undefined,
        state,
        picks,
        models,
        textures: [...textures],
        render: { file: output, view: image.view },
      };

      if (printJson(options, payload)) return;

      printStep("minecraft", workspace.setup.mcVersion);
      const primary = special ?? emoji;
      if (primary) printStep("emoji", primary.name);
      if (!special) {
        printStep(
          "state",
          Object.entries(state)
            .map(([key, value]) => `${key}=${value}`)
            .join(",") || "(none)",
        );
        printStep("models", models.join(", "));
        printStep("textures", [...textures].join(", ") || "(none)");
      }
      printStep("render", `${displayPath(output)} · ${image.view}`);
      if (workspace.registry.skipped.some(skip => skip.block === block)) {
        printDetail("this block is skipped by the auto generator");
      }
      printStep("total", formatDuration(Date.now() - started));
    } finally {
      workspace.dispose();
    }
  });
}

export function registerInspectItem(program: Command): void {
  const command = addPackOptions(
    program
      .command("inspect-item <item>")
      .description("Show the GUI item model and render one inventory icon")
      .option("-s, --size <px>", "Output edge length in pixels", String(DEFAULT_INVENTORY_SIZE))
      .option("-o, --out <png>", "Output PNG path")
      .option("--json", "Print JSON"),
  );

  command.action(async (item: string, options: InspectItemCliOptions) => {
    const started = Date.now();
    const size = parseSize(options.size);
    beginRun(options, `Inspect ${item}`);
    const workspace = await openWorkspace(options, Boolean(options.json));
    try {
      if (!isPackName(item)) {
        throw new Error(`no item model for '${item}'`);
      }

      const definition = workspace.resolver.stack.json<ItemModelDefinition>(`items/${item}.json`);
      if (!definition) throw new Error(`no item model for '${item}'`);

      const result = buildInventoryIcons(workspace.resolver, workspace.registry.itemEmojis, { items: [item] });
      const icon = result.icons[0];
      if (!icon) throw new Error(result.skipped[0]?.reason ?? "no inventory icon");
      const image = renderInventoryIcon(icon, workspace.context, { size, shading: true });
      const output = path.resolve(options.out ?? path.join("out", "inspect", `${item}.png`));
      fs.mkdirSync(path.dirname(output), { recursive: true });
      fs.writeFileSync(output, image.png);

      const nodes = selectItemNodes(definition.model);
      const payload = {
        minecraft: workspace.setup.mcVersion,
        item,
        nodes: nodes.map(node =>
          node.kind === "model"
            ? { kind: node.kind, model: node.ref, tints: node.tints, transforms: node.chain.length }
            : { kind: node.kind, base: node.base, transforms: node.chain.length },
        ),
        icon:
          icon.kind === "model"
            ? { kind: icon.kind, models: icon.parts.map(part => part.ref) }
            : icon.kind === "sprite"
              ? { kind: icon.kind, textures: icon.textures }
              : { kind: icon.kind, emoji: icon.emoji },
        render: { file: output, view: image.view },
      };

      if (printJson(options, payload)) return;

      printStep("minecraft", workspace.setup.mcVersion);
      printStep(
        "nodes",
        nodes.map(node => (node.kind === "model" ? node.ref : `special ${node.base ?? ""}`.trim())).join(", ") ||
          "(none)",
      );
      printStep(
        "icon",
        icon.kind === "model"
          ? `model ${icon.parts.map(part => part.ref).join(", ")}`
          : icon.kind === "sprite"
            ? `sprite ${icon.textures.join(", ")}`
            : `special ${icon.emoji}`,
      );
      printStep("render", `${displayPath(output)} · ${image.view}`);
      printStep("total", formatDuration(Date.now() - started));
    } finally {
      workspace.dispose();
    }
  });
}
