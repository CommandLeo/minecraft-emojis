## Project

- Generates 2D side-view Minecraft block emojis and creative-inventory item icons from blockstates, models and textures.
- Use Bun for all tooling; the built CLI targets Node 22.20+. No Java or Minecraft install is needed.
- `src/index.ts` is the public API, `src/cli.ts` the CLI; `tsdown` builds both into `dist/`.

## Commands

- Check order: `bun run format`, `bun run lint`, `bun run typecheck`, `bun test`, `bun run build`.
- One test file: `bun test test/unit/primary.test.ts`; one test name: `bun test -t "primary"`. `bun test test/unit` is the fast, offline loop.
- `bun run verify` fetches the packs into `.cache`, then runs all tests; it is the only check that downloads packs.
- `-v/--version` selects the Minecraft version; there is no app-version flag.

## Tests and generated files

- Integration tests in `test/integration` skip per file unless `.cache/version_manifest_v2.json`, the client JAR for its latest release, and a zip for every default Modrinth pack are present. A fast green `bun test` may mean they were skipped; run `bun run verify` after rendering changes.
- Unit tests use the temp pack in `test/helpers/fixture-pack.ts` and local servers, so they need no network.
- Package scripts and integration tests use the repo-local `.cache`; keep it there.
- `render-emojis` overwrites files but leaves stale PNGs. Use `--clean`, or `--primary` with no names, before a full render after renaming or removing emojis.
- `render-inventory` clears `out/inventory` on a full run; use `--clean` for a narrowed run.
- A narrowed run leaves `manifest.json` untouched; only a full or `--clean` run rewrites it.
- `out/`, `dist/` and `.cache/` are generated and gitignored.
- Iterate with `render-emojis <name>`, `render-inventory <item> -s 128 -o /tmp/...`, `--only`, `inspect-block` or `inspect-item`.

## Architecture

- `src/packs/` downloads the client JAR and Modrinth packs into the cache, resolves blockstates to models, and loads models and textures through a `PackFiles` reader (`dirPackFiles` for local packs, the zip reader otherwise).
- `src/render/` projects models orthographically. `View` is `south|north|east|west|top|gui`; `projectParts` takes an optional per-part affine for inventory poses and can fit oversized geometry into the canvas.
- `src/core/` holds cache, download, PNG encode/decode, image helpers, config and logging.
- `src/emoji/` builds the set: `generate.ts` creates the base emoji per block from a canonical state, `directions.ts` creates `<block>_<direction>` variants, `variants/` and `specials/` hold explicit defs, `overrides.ts` collects them, `registry.ts` merges and builds the primary map, `primary.ts` picks one emoji per block, `policy.ts` holds shared naming and view sets, and `items.ts` builds flat item sprites and the item-to-emoji map.
- `src/inventory/` builds the second set: `icons.ts` walks the GUI item model tree, composes `display.gui` and node transformations, and classifies items as sprite, model or special; `render.ts` projects them.
- `src/commands/` holds CLI wrappers. `shared.ts` opens packs (`openPacks`) and the full workspace (`openWorkspace`), selects defs and parses sizes. Dispose the workspace in `finally`, as the existing commands do.
- `runRender` writes only when `out` is set; omit it to render in memory and get `png` buffers on `rendered`. Library calls are silent unless `silent: false`; the CLI opts in. The manifest is always returned and carries metadata only; file paths and hashes are not recorded.
- Options mirror CLI flags, so `size` is a string (`"32"`).
- Import aliases are in `package.json#imports`: `#core/*`, `#packs/*`, `#render/*`, `#emoji/*`, `#inventory/*`, `#commands/*`. Relative imports in `src/` keep the `.ts` extension.
- `tsconfig` is strict with `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters` and `verbatimModuleSyntax`; guard indexed reads and use `import type` for types.

## Gotchas

- Names are unique; the registry throws on duplicates. Explicit defs win by name, and a generated base is dropped when it matches an explicit def's name or model key. Directional blocks emit only their named directions, not a plain `<block>` name.
- Use `covers` when a special represents another block id (`water_source` -> `water`).
- Entity and block-entity textures are authored y-down. Use `entityUpFaces` from `specials/entity-box.ts` for y-up boxes; `entityBox` keeps the older chest/latch UV convention. Getting this wrong flips faces vertically.
- Redstone Tweaks `.rpo` conditional overlays are not parsed. Use the pack's `no_indicator` models for hoppers; the default `hopper/side` has the powered red band.
- Item sprites come from `items/*.json`, not `models/item`: `loadModel` cannot load `builtin/generated`, so `packs/item-model.ts` walks raw parents itself. `layerN` order is draw order; item tints index layers. An item that names a block always gets `_item` (`barrier_item`) and `covers` that block, so the sprite never stands in for it.
- Flat ground cover (`pink_petals`, `wildflowers`, `leaf_litter`) is top-only. Rails get `_top` only for straight shapes (ascending slopes are invisible from above), and rail item icons reuse the straight top view. Keep the powered `_on` side variants even when they look like `_off`.
- Inventory icons use the item's own model, not the blockstate, so fences and stairs keep their `_inventory` pose. `display.gui` is applied as translate, rotate, scale around the centered model; node `transformation`s apply before that. Specials reuse the base model's display and `gui_light`; `shield` and `air` are skipped.
- Redstone Tweaks' item models may point at the powered or indicator variant. Inventory model refs switch to a `block/<name>/no_indicator/<model>` sibling when it exists (droppers and dispensers); item sprites were already indicator-free. Hand-built special models are y-up, so a special base pose's Z roll is dropped (copper golem statue).

## Docs and naming

- `docs/naming.md` is the naming reference. Code and tests win when they disagree.
- `docs/cli.md`, `docs/packs.md` and `docs/emoji-generation.md` cover commands, packs and rendering.
- When changing a primary rule, update `test/unit/primary.test.ts`, the primary assertions in `test/integration/registry.test.ts`, and `docs/naming.md`.
- Write Markdown prose as one line per paragraph; do not hard-wrap.

## Debugging

- `bun run src/cli.ts inspect-block <block> [--state ...] [--view ...]` prints resolved models and textures and renders one block.
- `bun run src/cli.ts inspect-item <item>` prints the GUI item nodes and renders one icon.
- `bun run src/cli.ts list-blocks --json` and `list-inventory --json` give coverage.
- `bun run src/cli.ts render-sheet [emojis|inventory] --only "..." --cell 96` makes a reviewable subset.
- `DEFAULT_MC_VERSION` is `latest`; integration tests use the latest release recorded in the cached manifest.
