#!/usr/bin/env node

import { Command } from "commander";

import { registerInspectBlock, registerInspectItem } from "#commands/inspect";
import { registerListBlocks, registerListEmojis, registerListInventory } from "#commands/list";
import { registerListPacks } from "#commands/list-packs";
import { registerRenderEmojis } from "#commands/render-emojis";
import { registerRenderInventory } from "#commands/render-inventory";
import { registerRenderSheet } from "#commands/sheet";
import { APP_VERSION } from "#core/config";
import { printErrorDetails } from "#core/log";

const program = new Command()
  .name("Minecraft Emojis")
  .description("Generate 2D Minecraft emojis and inventory icons from resource packs")
  .version(APP_VERSION, "-V, --version", "Print the app version")
  .action(() => program.help());

registerRenderEmojis(program);
registerRenderInventory(program);
registerRenderSheet(program);
registerListEmojis(program);
registerListBlocks(program);
registerListInventory(program);
registerInspectBlock(program);
registerInspectItem(program);
registerListPacks(program);

try {
  await program.parseAsync();
} catch (error) {
  printErrorDetails(error);
  process.exit(1);
}
