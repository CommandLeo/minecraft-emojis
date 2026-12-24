# How emojis are generated

This page covers the emoji set. Inventory icons use the same assets through a different pipeline; see [Inventory icons](#inventory-icons).

## Blocks

The generator reads every blockstate in the base pack. For each block it:

1. Collects the state properties from the blockstate's variants and multipart conditions.
2. Builds a canonical state from a small semantic preference table: `facing=south`, `axis=y`, `half=bottom`, `thickness=tip`, `open=false`, connection sides `none`, and so on. Multipart conditions only mention the connected value, so connection properties still default to the off state.
3. Resolves the matching model or models and renders the south view.
4. Falls back to a top view for flat models such as lily pads and stems.
5. Reports blocks with no block-model geometry (block entities, fluids, air) as skipped.

Emoji names are block ids, except for blocks covered by a direction set. The generator takes tints from the item model's `tints` list and applies them through each face's `tintindex`, so leaves get their constant color and grass and foliage sample the vanilla colormap. Potted plants inherit the tint of the plant they contain, and pumpkin and melon stems use the vanilla stem palette for their age. Mature crops use their grown age as the base emoji; campfires use the lit state so the flame shows, and keep their unlit logs as `<block>_off`.

Wall blocks render their center post in the generated base (`up=true`, sides `none`); the `_left`, `_right` and `_double` connection variants are added by the connection family.

Run `list-blocks` to see the status of every block, or `inspect-block` to debug one.

## Items

The generator also reads `items/*.json`. An item whose definition resolves to a flat `builtin/generated` model becomes an item sprite built from its `layer0...N` textures, sampled nearest-neighbour at the output size. The generator applies constant and numeric default tints per layer. Items without a flat inventory model fall back to the block emoji for the same id (logs, chests, banners and similar).

Generated banners carry their base dye colour. Pass `bannerPatterns` to `renderEmoji` or `renderInventoryIcon` to overlay pattern layers in order, using vanilla pattern IDs and dye colours. The banner definition or inventory icon supplies the base colour and view; edge-on left and right views only show the cloth edge. Pattern textures come from `textures/entity/banner/<pattern>.png`, so pack overrides apply. `bannerColor` overrides the banner base colour. Without these options, banners render in their plain base colour. `OMINOUS_BANNER` exports the vanilla ominous banner's white base and eight ordered layers.

The shield uses the same options. `bannerColor` dyes the shield's banner field, and `bannerPatterns` overlays shield pattern textures from `textures/entity/shield/<pattern>.png`. If patterns are given without `bannerColor`, the field defaults to white. Without either option, the undecorated shield renders unchanged.

Flat item sprites whose item model has a `minecraft:potion` tint accept a `tint` render option (`#rgb` or `#rrggbb`) in `renderEmoji` and `renderInventoryIcon`. It replaces only potion-tinted layers, so a tipped arrow gets a coloured head while its shaft keeps its normal colours. Other layers and tints stay unchanged, and omitting the option keeps the default render. The caller supplies the colour and output name; no potion types are generated automatically. Block models, special icons and sprites without a potion tint reject the option.

An item sprite named after an item that has no block form keeps the plain item id (`apple`, `diamond_sword`). An item that also names a block always gets an `_item` suffix (`acacia_sapling_item`, `torch_item`, `barrier_item`), so the sprite never stands in for the block emoji. Both stay in the set. `registry.itemEmojis` maps every item id to its item sprite, block emoji or same-named hand-built model. `shield` is the one hand-built model with no block form, so it maps straight to `shield`. The four rail items are the one sprite exception. Their flat icons are the same picture as the straight rail top view, so they map to `rail_straight_top` and the powered, detector and activator equivalents.

## Inventory icons

A second set renders one icon per item in the GUI pose from the creative inventory. It reads the item's own `items/<id>.json` model tree rather than the blockstate, so fences use `_inventory` models and stairs/fences keep the orientation the game gives them.

The renderer applies the model's `display.gui` transform: scale, rotation about the model center, then translation, followed by an orthographic camera. Flat models keep the sprite compositor. Composite models (beds) apply each node's `transformation`. The renderer scales down and centers geometry that leaves the 16-unit icon (beds, shelves).

Special-renderer items (chests, shulkers, heads, banners, pots, conduit, copper golems, shield) reuse the matching hand-built emoji model, posed with the special base model's `display.gui` and `gui_light`. The renderer drops a base pose's 180° Z roll because the hand-built models are already y-up, which keeps the copper golem statue upright; smaller GUI tilts such as the shield's stay. Item models that have a Redstone Tweaks `block/<name>/no_indicator/<model>` sibling use it, so droppers and dispensers do not show the powered band. Hoppers, doors and pistons already use flat or indicator-free models. `air` is the only skipped item. Icons default to 128 px; the GUI face light is on unless `--no-shading` is passed.

## Explicit definitions

Directional and stateful extra emojis live in `src/emoji/variants/` and `src/emoji/specials/`:

- `variants/families.ts` covers doors, trapdoors, barrels, cauldrons, fence gates, beds, tripwire, anvils, coral wall fans, cocoa ages, candle counts and double plants.
- `variants/connections.ts` covers left, right and double wall, fence, pane and bar connections.
- `variants/signs.ts` covers hanging sign front and side views.
- `variants/mature.ts` covers `<block>_mature` for plants whose young base stays useful, and bee nest and beehive `_full` states.
- `variants/redstone.ts` covers lamps, observers, pistons, droppers, diodes, rails, hoppers, torches, copper bulbs and crafters.
- `specials/` covers models with no block geometry: chests (normal, trapped, ender and copper), shulker boxes, bells, skulls and heads, decorated pots, banner tops, conduit, copper golem statues, the shield, fluids, redstone dust, note blocks and the extended piston arm.

Buttons and levers are not hand-written. The directional generator covers every button type with `<block>_<direction>` names, and adds powered `_on` variants for levers.

An explicit definition wins when it has the same name as a generated one. Definitions are data. Add a variant by pushing a `BlockDef` with a block, an optional state and a view. Use `covers` on a synthetic model that renders a block under a different name (`water_source` covers `water` and `bubble_column`).

## Registry behavior

The registry emits a directional block only as its named directions. It does not also emit the plain `<block>` emoji. It drops a generated base when that base picks the same model as an explicit definition (`barrel` versus `barrel_front`, for example).

Building the registry generates directional variants. The registry drops a variant that cannot render from its locked view.

## Known limitations

- Block entities outside the chest, shulker, bell, skull, pot, banner and fluid specials have no block-model geometry and are skipped.
- The generator ignores pack overlays.
- Biome tints use the item model's temperature and downfall, not a selected biome.
- The generated set is best effort. A few plants and unusual models may look odd from the side. Use `--exclude` or an explicit override to handle them.
- The default Minecraft version is the latest full release. Packs are unpinned and resolve for the selected version, but assets can change between runs.
