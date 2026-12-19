import type { Command } from "commander";

import { formatDuration, printDetail, printStep } from "#core/log";

import { addPackOptions, beginRun, openPacks, type PackCliOptions } from "./shared.ts";

interface PacksCliOptions extends PackCliOptions {
  json?: boolean;
}

export function registerListPacks(program: Command): void {
  const command = addPackOptions(
    program
      .command("list-packs")
      .description("Resolve, download and list the resource pack stack")
      .option("--json", "Print JSON"),
  );

  command.action(async (options: PacksCliOptions) => {
    const started = Date.now();
    beginRun(options, "Minecraft Emojis", "resource packs");
    const setup = await openPacks(options, Boolean(options.json));
    try {
      const payload = {
        minecraft: setup.mcVersion,
        cache: setup.cache.dir,
        temporary: setup.cache.temporary,
        packs: setup.packs.map(pack => ({
          name: pack.name,
          version: pack.version,
          source: pack.source,
          path: pack.path,
          format: pack.format,
          description: pack.description,
          disable: pack.disable,
          enable: pack.enable,
        })),
      };

      if (options.json) {
        console.log(JSON.stringify(payload, null, 2));
        return;
      }

      printStep("minecraft", setup.mcVersion);
      printStep("cache", setup.cache.temporary ? "(temporary)" : setup.cache.dir);
      for (const pack of setup.packs) {
        const source = pack.source === "inline" ? "built-in" : `${pack.version ?? "local"} · ${pack.source}`;
        printStep(pack.name, source);
        printDetail(pack.path);
        if (pack.enable !== undefined) printDetail(`allowed: ${pack.enable.join(", ") || "(none)"}`);
        if (pack.disable.length > 0) printDetail(`disabled: ${pack.disable.join(", ")}`);
      }
      printStep("total", formatDuration(Date.now() - started));
    } finally {
      setup.dispose();
    }
  });
}
