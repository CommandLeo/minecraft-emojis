# Minecraft Emojis

[![npm version](https://img.shields.io/npm/v/minecraft-emojis)](https://www.npmjs.com/package/minecraft-emojis)
[![npm downloads](https://img.shields.io/npm/dm/minecraft-emojis)](https://www.npmjs.com/package/minecraft-emojis)
[![Node.js](https://img.shields.io/node/v/minecraft-emojis)](https://www.npmjs.com/package/minecraft-emojis)
[![license](https://img.shields.io/npm/l/minecraft-emojis)](LICENSE)

Renders Minecraft blocks and items as PNG sprites.

<img src="assets/demo.gif" width="720" alt="CLI demo">

## Overview

Minecraft Emojis builds the images from Minecraft's own models and textures, so they match the game's look. It produces two sets:

- **Emojis**: 32px sprites of every vanilla block for custom chat emoji, plus directional and state variants and sprites for flat items.
- **Inventory icons**: 128px item sprites in the pose the creative inventory uses.

Each set has a manifest. `render-sheet` also composes either set into a contact sheet: one grid PNG with a JSON index of its cells. On the first run the tool downloads the Minecraft client JAR and required resource packs, then reads them from a local cache. You do not need Minecraft or Java installed.

## Install

```bash
npm install -g minecraft-emojis
```

Or run it without installing:

```bash
npx minecraft-emojis
```

Requires Node.js 22.20 or newer.

## Usage

```bash
minecraft-emojis render-emojis      # out/emojis/ and out/manifest.json
minecraft-emojis render-inventory   # out/inventory/ and its manifest
minecraft-emojis render-sheet       # out/sheet.png and out/sheet.json
```

The first run downloads the client JAR and resource packs into the user cache, `~/.cache/minecraft-data` on Linux. Pass `-c <path>` to keep the cache elsewhere, or `--no-cache` to use a temporary directory. The [CLI reference](docs/cli.md) covers every command and option.

## Library

```ts
import { runRender } from "minecraft-emojis";

const { rendered, manifest } = await runRender(names, { size: "32" });

// rendered[i].png is a Buffer; nothing was written.
```

Pass `out` to write `<out>/emojis/*.png` and `<out>/manifest.json`. Library calls are silent by default; pass `silent: false` for the header, progress bar and recap, or `silent: false, json: true` for JSON logs.

To colour a flat item whose model uses a potion tint, pass `tint` to `renderEmoji` or `renderInventoryIcon`:

```ts
const image = renderEmoji(def, context, { size: 32, tint: "#f82423" });
```

## Development

```bash
git clone https://github.com/CommandLeo/minecraft-emojis
cd minecraft-emojis
bun install
```

## Documentation

- [CLI reference](docs/cli.md)
- [Resource packs and cache](docs/packs.md)
- [How emojis are generated](docs/emoji-generation.md)
- [Emoji naming](docs/naming.md)

## License

LGPL-3.0-or-later. See [LICENSE](LICENSE).
