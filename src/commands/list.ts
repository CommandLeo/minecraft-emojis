import type { Command } from "commander";

import { formatCount, formatDuration, printStep } from "#core/log";
import { baseBlockNames } from "#emoji/generate";
import { buildInventoryIcons } from "#inventory/icons";

import { addPackOptions, beginRun, openWorkspace, selectDefs, type PackCliOptions } from "./shared.ts";

interface ListEmojiCliOptions extends PackCliOptions {
  primary?: boolean;
  only?: string;
  exclude?: string;
  json?: boolean;
}

interface ListBlocksCliOptions extends PackCliOptions {
  json?: boolean;
}

interface ListInventoryCliOptions extends PackCliOptions {
  json?: boolean;
}

export function registerListEmojis(program: Command): void {
  const command = addPackOptions(
    program
      .command("list-emojis")
      .description("List emoji names")
      .option("--primary", "List only the primary emoji per block")
      .option("--only <patterns>", "Comma-separated name globs to keep")
      .option("--exclude <patterns>", "Comma-separated name globs to drop")
      .option("--json", "Print JSON"),
  );

  command.action(async (options: ListEmojiCliOptions) => {
    const started = Date.now();
    beginRun(options, "Emojis");
    const workspace = await openWorkspace(options, Boolean(options.json));
    const { defs } = selectDefs(workspace.registry, [], options);

    if (options.json) {
      console.log(
        JSON.stringify(
          {
            minecraft: workspace.setup.mcVersion,
            count: defs.length,
            emojis: defs.map(def => ({
              name: def.name,
              block: def.kind === "block" ? def.block : undefined,
              state: def.kind === "block" ? def.state : undefined,
              view: def.view,
            })),
            skipped: workspace.registry.skipped,
          },
          null,
          2,
        ),
      );
      return;
    }

    printStep("minecraft", workspace.setup.mcVersion);
    printStep("emojis", `${formatCount(defs.length)} selected`);
    for (const def of defs) console.log(def.name);
    printStep("total", formatDuration(Date.now() - started));
  });
}

export function registerListBlocks(program: Command): void {
  const command = addPackOptions(
    program
      .command("list-blocks")
      .description("List every vanilla block and whether it renders")
      .option("--json", "Print JSON"),
  );

  command.action(async (options: ListBlocksCliOptions) => {
    const started = Date.now();
    beginRun(options, "Blocks");
    const workspace = await openWorkspace(options, Boolean(options.json));
    const blocks = baseBlockNames(workspace.resolver);
    const reasons = new Map(workspace.registry.skipped.map(skip => [skip.block, skip.reason]));
    const rows = blocks.map(block => {
      const emoji = workspace.registry.primaryEmoji(block);
      return {
        block,
        available: Boolean(emoji),
        emoji,
        reason: emoji ? undefined : (reasons.get(block) ?? "no emoji"),
      };
    });

    if (options.json) {
      console.log(
        JSON.stringify(
          {
            minecraft: workspace.setup.mcVersion,
            count: rows.length,
            available: rows.filter(row => row.available).length,
            blocks: rows,
          },
          null,
          2,
        ),
      );
      return;
    }

    printStep("minecraft", workspace.setup.mcVersion);
    printStep("blocks", `${formatCount(rows.length)} total`);
    for (const row of rows) {
      if (row.available) console.log(`available  ${row.block} -> ${row.emoji}`);
      else console.log(`skipped    ${row.block} (${row.reason})`);
    }
    printStep("total", formatDuration(Date.now() - started));
  });
}

export function registerListInventory(program: Command): void {
  const command = addPackOptions(
    program
      .command("list-inventory")
      .description("List every vanilla item and whether it has an inventory icon")
      .option("--json", "Print JSON"),
  );

  command.action(async (options: ListInventoryCliOptions) => {
    const started = Date.now();
    beginRun(options, "Inventory");
    const workspace = await openWorkspace(options, Boolean(options.json));
    const result = buildInventoryIcons(workspace.resolver, workspace.registry.itemEmojis);
    const icons = new Map(result.icons.map(icon => [icon.item, icon]));
    const reasons = new Map(result.skipped.map(skip => [skip.item, skip.reason]));
    const rows = result.items.map(item => {
      const icon = icons.get(item);
      return {
        item,
        available: Boolean(icon),
        kind: icon?.kind,
        emoji: icon?.kind === "special" ? icon.emoji : undefined,
        reason: icon ? undefined : (reasons.get(item) ?? "no icon"),
      };
    });

    if (options.json) {
      console.log(
        JSON.stringify(
          {
            minecraft: workspace.setup.mcVersion,
            count: rows.length,
            available: rows.filter(row => row.available).length,
            items: rows,
          },
          null,
          2,
        ),
      );
      return;
    }

    printStep("minecraft", workspace.setup.mcVersion);
    printStep("items", `${formatCount(rows.length)} total`);
    for (const row of rows) {
      if (row.available) console.log(`available  ${row.item} -> ${row.kind}${row.emoji ? ` (${row.emoji})` : ""}`);
      else console.log(`skipped    ${row.item} (${row.reason})`);
    }
    printStep("total", formatDuration(Date.now() - started));
  });
}
