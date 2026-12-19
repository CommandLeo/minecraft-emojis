import fs from "node:fs";
import path from "node:path";

import type { Command } from "commander";

import { blit, createImage, parseColor } from "#core/image";
import {
  configureLog,
  formatCount,
  formatDuration,
  getLogMode,
  printStep,
  printWarning,
  startProgress,
} from "#core/log";
import { encodeRgba } from "#core/png";
import { EmptyRenderError, type RenderedImage } from "#emoji/render";
import { buildInventoryIcons } from "#inventory/icons";
import { renderInventoryIcon } from "#inventory/render";

import {
  addPackOptions,
  beginRun,
  displayPath,
  logModeFor,
  matchesSelection,
  openWorkspace,
  parseSize,
  renderDef,
  selectDefs,
  type PackCliOptions,
} from "./shared.ts";

type SheetSet = "emojis" | "inventory";

export interface SheetCliOptions extends PackCliOptions {
  out: string;
  cell?: string;
  cols?: string;
  shading?: boolean;
  checkerboard?: boolean;
  background?: string;
  primary?: boolean;
  only?: string;
  exclude?: string;
  json?: boolean;
}

interface SheetCell {
  name: string;
  render(size: number): RenderedImage;
}

/** Hard cap so a large --cell cannot allocate hundreds of megabytes for one sheet. */
const MAX_SHEET_PIXELS = 25_000_000;

function sheetSet(value: string | undefined): SheetSet {
  const set = (value ?? "emojis").toLowerCase();
  if (set !== "emojis" && set !== "inventory") {
    throw new Error(`invalid sheet set '${set}'; expected emojis or inventory`);
  }
  return set;
}

export function registerRenderSheet(program: Command): void {
  const command = addPackOptions(
    program
      .command("render-sheet [set]")
      .description("Render a contact sheet of emojis or inventory icons")
      .option("-o, --out <dir>", "Output root directory", "out")
      .option("--cell <px>", "Cell edge length in pixels")
      .option("--cols <n>", "Columns in the grid")
      .option("--shading", "Apply Minecraft's per-face light factors (emoji sheets)")
      .option("--checkerboard", "Fill the background with a checkered grid")
      .option("--background <color>", "Fill the background with a solid color (#rgb or #rrggbb)")
      .option("--primary", "Use only one primary emoji per block")
      .option("--only <patterns>", "Comma-separated name globs to keep")
      .option("--exclude <patterns>", "Comma-separated name globs to drop")
      .option("--json", "Print logs as JSON lines"),
  );

  command.action(async (set: string | undefined, options: SheetCliOptions) => {
    try {
      await runRenderSheet(set, { ...options, silent: options.silent ?? false });
    } catch (error) {
      configureLog({ mode: logModeFor(options, Boolean(options.json)) });
      throw error;
    }
  });
}

export async function runRenderSheet(set: string | undefined, options: SheetCliOptions): Promise<void> {
  const previousLogMode = getLogMode();
  try {
    const started = Date.now();
    const kind = sheetSet(set);
    if (kind === "inventory" && options.primary) {
      throw new Error("--primary is only meaningful for emoji sheets");
    }
    const cell = parseSize(options.cell ?? (kind === "inventory" ? "64" : "40"));
    const defaultCols = kind === "inventory" ? 24 : 16;
    const silent = options.silent ?? true;
    beginRun({ ...options, silent }, "Contact sheet", `${kind} · ${cell}px cells`);
    const workspace = await openWorkspace({ ...options, silent }, Boolean(options.json));
    try {
      let cells: SheetCell[];
      if (kind === "inventory") {
        const items = workspace.resolver.stack.baseAssetNames("items").filter(name => matchesSelection(name, options));
        const result = buildInventoryIcons(workspace.resolver, workspace.registry.itemEmojis, { items });
        cells = result.icons
          .filter(icon => matchesSelection(icon.item, options))
          .map(icon => ({
            name: icon.item,
            render: size => renderInventoryIcon(icon, workspace.context, { size, shading: true }),
          }));
      } else {
        const { defs } = selectDefs(workspace.registry, [], options);
        cells = defs.map(def => ({
          name: def.name,
          render: size => renderDef(workspace, def, size, Boolean(options.shading)),
        }));
      }

      if (cells.length === 0) throw new Error("nothing selected");
      const columns = Math.min(Math.max(1, Number.parseInt(options.cols ?? "", 10) || defaultCols), cells.length);

      const rows = Math.ceil(cells.length / columns);
      const width = columns * cell;
      const height = rows * cell;
      if (width * height > MAX_SHEET_PIXELS) {
        throw new Error(
          `sheet too large: ${width}x${height} (${width * height} px > ${MAX_SHEET_PIXELS} px); reduce --cell or --cols`,
        );
      }
      const sheet = createImage(width, height);

      if (options.checkerboard && options.background) {
        throw new Error("--checkerboard and --background cannot be combined");
      }
      if (options.checkerboard || options.background) {
        const solid = options.background ? parseColor(options.background) : null;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const index = (y * width + x) * 4;
            const shade = ((x >> 3) + (y >> 3)) % 2 === 0 ? 210 : 170;
            for (let channel = 0; channel < 3; channel++) {
              sheet.data[index + channel] = solid ? (solid[channel] as number) : shade;
            }
            sheet.data[index + 3] = 255;
          }
        }
      }

      const placed: Array<{ row: number; col: number; name: string }> = [];
      let skipped = 0;
      const progress = startProgress({ label: "sheet", total: cells.length, unit: "cells" });
      for (let index = 0; index < cells.length; index++) {
        const current = cells[index] as SheetCell;
        const col = index % columns;
        const row = Math.floor(index / columns);
        try {
          const image = current.render(cell);
          blit(sheet, image.data, col * cell, row * cell);
          placed.push({ row: row + 1, col: col + 1, name: current.name });
        } catch (error) {
          if (!(error instanceof EmptyRenderError)) {
            printWarning(`${current.name}: ${error instanceof Error ? error.message : String(error)}`);
          }
          skipped++;
        }
        progress.update(index + 1, current.name);
      }
      progress.done();

      const root = path.resolve(options.out);
      const outDir = kind === "inventory" ? path.join(root, "inventory") : root;
      fs.mkdirSync(outDir, { recursive: true });
      const pngFile = path.join(outDir, "sheet.png");
      const jsonFile = path.join(outDir, "sheet.json");
      fs.writeFileSync(pngFile, encodeRgba(sheet));
      fs.writeFileSync(
        jsonFile,
        `${JSON.stringify({ minecraft: workspace.setup.mcVersion, set: kind, cell, cols: columns, rows, cells: placed }, null, 2)}\n`,
      );

      printStep("minecraft", workspace.setup.mcVersion);
      printStep("sheet", `${formatCount(placed.length)} cells · ${columns}x${rows}`);
      printStep("background", options.background ?? (options.checkerboard ? "checkerboard" : "transparent"));
      printStep("image", displayPath(pngFile));
      printStep("index", displayPath(jsonFile));
      if (skipped > 0) printStep("skipped", String(skipped));
      printStep("total", formatDuration(Date.now() - started));
    } finally {
      workspace.dispose();
    }
  } finally {
    configureLog({ mode: previousLogMode });
  }
}
