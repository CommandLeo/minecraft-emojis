import fs from "node:fs";
import path from "node:path";

import type { Command } from "commander";

import { APP_VERSION, DEFAULT_INVENTORY_SIZE } from "#core/config";
import {
  configureLog,
  formatCount,
  formatDuration,
  getLogMode,
  printStep,
  printWarning,
  startProgress,
} from "#core/log";
import { EmptyRenderError } from "#emoji/render";
import { buildInventoryIcons } from "#inventory/icons";
import { renderInventoryIcon } from "#inventory/render";

import {
  addPackOptions,
  beginRun,
  displayPath,
  logModeFor,
  matchesSelection,
  openWorkspace,
  packManifest,
  parseSize,
  splitList,
  type PackCliOptions,
} from "./shared.ts";

export interface InventoryCliOptions extends PackCliOptions {
  out: string;
  size: string;
  shading: boolean;
  clean?: boolean;
  only?: string;
  exclude?: string;
  json?: boolean;
}

export interface InventoryRenderResult {
  missing: string[];
  errors: string[];
}

interface ManifestIcon {
  item: string;
  kind: string;
  emoji?: string;
}

export async function runRenderInventory(
  names: string[],
  options: InventoryCliOptions,
): Promise<InventoryRenderResult> {
  const previousLogMode = getLogMode();
  try {
    const started = Date.now();
    const silent = options.silent ?? true;
    const size = parseSize(options.size);
    beginRun({ ...options, silent }, "Inventory icons", `${size}px`);
    const workspace = await openWorkspace({ ...options, silent }, Boolean(options.json));
    try {
      const availableItems = new Set(
        [...workspace.resolver.stack.list("items").keys()]
          .filter(file => file.endsWith(".json"))
          .map(file => file.slice(0, -".json".length)),
      );
      const missing = names.filter(name => !availableItems.has(name));
      for (const name of missing) printWarning(`unknown item '${name}'`);

      const result = buildInventoryIcons(workspace.resolver, workspace.registry.itemEmojis, {
        items: names.length > 0 ? names : undefined,
      });

      const wanted = new Set(names);
      const selected = result.icons.filter(
        icon => (names.length === 0 || wanted.has(icon.item)) && matchesSelection(icon.item, options),
      );
      const skipped = result.skipped.filter(
        skip => (names.length === 0 || wanted.has(skip.item)) && matchesSelection(skip.item, options),
      );

      const root = path.resolve(options.out);
      const iconDir = path.join(root, "inventory");
      fs.mkdirSync(iconDir, { recursive: true });

      const fullRun =
        names.length === 0 && splitList(options.only).length === 0 && splitList(options.exclude).length === 0;
      // A full run replaces the directory; --clean also clears a narrowed run.
      const cleared = options.clean || fullRun;
      const replace = cleared && selected.length > 0;
      if (replace) {
        for (const file of fs.readdirSync(iconDir)) {
          // A full render invalidates the old contact sheet as well as the icons.
          if (file.endsWith(".png") || file === "sheet.json") fs.unlinkSync(path.join(iconDir, file));
        }
      }

      const rendered: ManifestIcon[] = [];
      const errors: string[] = [];
      const failures: Array<{ item: string; reason: string }> = [];
      const shading = options.shading !== false;

      const progress = startProgress({ label: "icons", total: selected.length, unit: "icons" });
      for (const [index, icon] of selected.entries()) {
        try {
          const image = renderInventoryIcon(icon, workspace.context, { size, shading });
          fs.writeFileSync(path.join(iconDir, `${icon.item}.png`), image.png);
          rendered.push({
            item: icon.item,
            kind: icon.kind,
            emoji: icon.kind === "special" ? icon.emoji : undefined,
          });
        } catch (error) {
          if (error instanceof EmptyRenderError) {
            skipped.push({ item: icon.item, reason: "nothing visible" });
          } else {
            const message = error instanceof Error ? error.message : String(error);
            errors.push(`${icon.item}: ${message}`);
            failures.push({ item: icon.item, reason: message });
            printWarning(`${icon.item}: ${message}`);
          }
        }
        progress.update(index + 1, icon.item);
      }
      progress.done();

      const manifest = {
        version: APP_VERSION,
        minecraft: workspace.setup.mcVersion,
        size,
        shading,
        only: options.only ?? null,
        exclude: options.exclude ?? null,
        packs: packManifest(workspace.setup.packs),
        icons: rendered,
        skipped: [...skipped, ...failures],
      };
      // A narrowed run leaves the full manifest alone; it describes the last directory-clearing run.
      const manifestFile = path.join(iconDir, "manifest.json");
      if (replace) {
        fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
      }

      printStep("minecraft", workspace.setup.mcVersion);
      printStep("icons", `${formatCount(rendered.length)} written to ${displayPath(iconDir)}`);
      printStep("skipped", formatCount(skipped.length + failures.length));
      printStep("manifest", replace ? displayPath(manifestFile) : "unchanged (narrowed run)");
      printStep("total", formatDuration(Date.now() - started));

      return { missing, errors };
    } finally {
      workspace.dispose();
    }
  } finally {
    configureLog({ mode: previousLogMode });
  }
}

export function registerRenderInventory(program: Command): void {
  const command = addPackOptions(
    program
      .command("render-inventory [items...]")
      .description("Render inventory icons for every item, or just the named ones")
      .option("-o, --out <dir>", "Output root directory", "out")
      .option("-s, --size <px>", "Output edge length in pixels", String(DEFAULT_INVENTORY_SIZE))
      .option("--no-shading", "Do not apply GUI face shading")
      .option("--clean", "Clear the icon directory even for a narrowed run")
      .option("--only <patterns>", "Comma-separated item globs to keep")
      .option("--exclude <patterns>", "Comma-separated item globs to drop")
      .option("--json", "Print logs as JSON lines"),
  );

  command.action(async (names: string[], options: InventoryCliOptions) => {
    try {
      const result = await runRenderInventory(names, { ...options, silent: options.silent ?? false });
      if (result.missing.length > 0 || result.errors.length > 0) process.exitCode = 1;
    } catch (error) {
      configureLog({ mode: logModeFor(options, Boolean(options.json)) });
      throw error;
    }
  });
}
