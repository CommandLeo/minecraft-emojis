# CLI reference

Every command accepts the pack options listed under [Common options](#common-options). During development use `bun run src/cli.ts <command>` or the matching package script. `-v/--minecraft-version <version>` selects the Minecraft version, and `-V/--version` prints the app version.

## Commands

| Command                       | What it does                                                             |
| ----------------------------- | ------------------------------------------------------------------------ |
| `render-emojis [names...]`    | Render all emojis, or just the named ones.                               |
| `render-inventory [items...]` | Render all inventory icons, or just the named items.                     |
| `render-sheet [set]`          | Compose emojis or inventory icons into a contact sheet.                  |
| `list-emojis`                 | Print emoji names.                                                       |
| `list-blocks`                 | Print every vanilla block and whether it renders.                        |
| `list-inventory`              | Print every vanilla item and whether it has an inventory icon.           |
| `inspect-block <block>`       | Show the resolved state, models and textures for a block, and render it. |
| `inspect-item <item>`         | Show the GUI item model and render one inventory icon.                   |
| `list-packs`                  | Resolve, download and list the resource pack stack.                      |

## Common options

The default follows the newest full release. `release` is the same, `snapshot` follows the newest snapshot, and a concrete id such as `26.3` pins one.

```text
-v, --minecraft-version <version>  Minecraft version (default: latest; release, snapshot or an id)
-c, --cache-dir <path>            Cache directory (default: the system cache directory)
    --no-cache                    Download into a temporary cache, removed on exit
    --pack <name=source>          Add a pack: modrinth:project[@version] or dir:path (repeatable)
    --skip-pack <name>            Leave out a pack (repeatable)
    --disable <pack:path>         Disable an asset path or glob in a pack (repeatable)
    --enable <pack:path>          Allow only an asset path or glob in a pack (repeatable)
    --no-default-packs            Use only explicit packs plus vanilla
    --refresh-packs               Re-resolve Modrinth versions instead of reusing cached ones
    --silent                      Suppress all log output
```

Log events go to stdout. Warnings, JSON logs and the progress bar use stderr. An interactive run draws a progress bar. A piped run prints only the one-line recap. `--json` switches logs to JSON lines on stderr, and on commands that report data it also prints the result as JSON on stdout. `--silent` drops both.

## render-emojis

`render-emojis` takes `-o/--out` (default `out`), `-s/--size` (default 32), `--shading`, `--primary`, `--items`, `--clean`, `--only <globs>`, `--exclude <globs>` and `--json`.

`--primary` renders one emoji per block. With a full selection (no names, `--only` or `--exclude`) it clears `out/emojis` first, so the directory does not keep the full set; a narrowed `--primary` run follows the narrowed-run rules below. `--items` adds the distinct item sprite emojis to a primary selection (`--primary --items`); without `--primary` the full set already contains them. `--clean` clears the directory for any run that selects at least one emoji, including a narrowed `--only` or named one; a run whose selection is empty leaves existing files and `manifest.json` untouched.

A narrowed run (named emojis, `--only` or `--exclude`) leaves `manifest.json` untouched; the manifest describes the last run that cleared the directory. Pass `--clean` on the narrowed run to replace it when at least one emoji is selected.

The CLI always writes, because `--out` defaults to `out`. Library callers omit `out` to render in memory; see the README's programmatic example.

## render-inventory

`render-inventory` takes `-o/--out` (default `out`), `-s/--size` (default 128), `--no-shading`, `--clean`, `--only <globs>`, `--exclude <globs>` and `--json`.

`render-inventory` writes icons to `out/inventory/<item>.png` with their own manifest. A full run clears `out/inventory` first. A narrowed run leaves existing files alone unless `--clean` is passed, and leaves `manifest.json` untouched unless `--clean` is passed; a selection that yields no icons leaves existing files and the manifest untouched even with `--clean`. `--no-shading` turns off the GUI face light, leaving every face at full brightness.

## render-sheet

`render-sheet [set]` accepts `emojis` (default) or `inventory` and takes `-o/--out`, `--cell`, `--cols`, `--shading`, `--checkerboard`, `--background <color>` (`#rgb` or `#rrggbb`), `--primary`, `--only`, `--exclude` and `--json`.

Emoji sheets default to `--cell 40` and `--cols 16`; inventory sheets default to `--cell 64` and `--cols 24`. Emoji sheets accept `--primary`; inventory sheets always use the GUI face light. The background is transparent by default; `--checkerboard` draws the alternating grid instead, and `--background` fills one solid color. The two cannot be combined.

Emoji sheets go to `out/sheet.png` and `out/sheet.json`. Inventory sheets go to `out/inventory/sheet.png` and `out/inventory/sheet.json`, so the two sets do not overwrite each other.

## inspect-block

`inspect-block` takes `--state facing=east,open=true`, `--view south|north|east|west|top`, `-s/--size` (default 32), `-o/--out` and `--json`. It starts from the state the generated emoji uses (canonical values, mature crop ages, the wall center post) and applies `--state` on top.

## inspect-item

`inspect-item` takes `-s/--size` (default 128), `-o/--out` and `--json`. It prints the GUI item-model nodes, the mapped emoji for special models, and writes one icon.

## list-emojis

`list-emojis` takes `--primary`, `--only`, `--exclude` and `--json`.

## list-blocks

`list-blocks` takes `--json` and prints every vanilla block with its primary emoji or the reason it is skipped.

## list-inventory

`list-inventory` takes `--json` and prints every vanilla item with its icon kind (`model`, `sprite` or `special`) or the reason it is skipped.

## list-packs

`list-packs` takes `--json`.

## Output

```text
out/
  emojis/<name>.png
  sheet.png
  sheet.json
  manifest.json
  inventory/<item>.png
  inventory/manifest.json
  inventory/sheet.png        # render-sheet inventory
  inventory/sheet.json
```

`emojis/` holds the chat emoji set. `inventory/` holds the GUI item icons. An item can appear in both.

`manifest.json` records the generator version and the Minecraft version, the packs (`name`, `version`, `source`, `format`, `disable`, optional `enable`), the render options (`size`, `shading`, `primary`, `only`, `exclude`), every emoji's block, state and view, the `primaryEmojis` block-to-emoji map, the `itemEmojis` item-to-emoji map, and the skipped entries (blocks without block-model geometry, emojis that rendered empty, and render failures).

`inventory/manifest.json` records the same pack and version fields, the icon size and shading, every item's kind and optional special emoji, and the skipped items.

`sheet.json` records the set, cell size, grid size and the row and column of each name. Cells follow the name order used everywhere else, one row at a time.
