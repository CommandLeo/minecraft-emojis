# Emoji naming

This page covers the emoji set. Inventory icons use the item id and live in `out/inventory/`; they do not affect emoji names.

## Directional variants

Any block with a `facing` or `face` property gets `<block>_<direction>` variants:

- Horizontal facing (shelves, stairs, furnaces, wall signs and others): `front`, `right`, `left`. Stairs make the half explicit: `bottom_front`, `bottom_right`, `bottom_left` and the matching `top_*` variants. Slabs use `bottom` and `top`. Glazed terracotta uses one plain `<color>_glazed_terracotta` emoji in its default rotation.
- Blocks that can face vertically (pistons, observers, barrels, droppers and others): `up`, `right`, `down`, `left`, `front`. Barrels use `front`, `side`, `up` and `down`.
- Face-mounted blocks (buttons, levers, grindstones): `top`, `right`, `bottom`, `left`, `front`. Levers add powered `<block>_<direction>_on` variants.
- Doors: `bottom_front`, `bottom_right`, `bottom_left` and `top_front`, `top_right`, `top_left`.
- Trapdoors: `top`, `bottom`, `bottom_right`, `bottom_left`, `bottom_front`.

Blocks with identical left and right side textures get a single `side` instead of separate `left` and `right` emojis: beehive, bee nest, barrel, furnace, blast furnace, smoker, carved pumpkin, jack o'lantern and campfires.

Fence gates get only their front view: `<wood>_fence_gate_front` closed and `<wood>_fence_gate_open` open. Their side views are hard to read. Big and small dripleaf, the big dripleaf stem, and calibrated sculk sensors also get only their front view. End rods and lightning rods skip the end-on `_front` view.

## Family names

Hanging signs use `<wood>_hanging_sign_front` and `<wood>_hanging_sign_side`. Wall hanging signs keep `<wood>_wall_hanging_sign_front` and add `_side`.

Skulls and heads come as the regular `<mob>_head` or `<mob>_skull` with `<mob>_head_left` and `_right`, plus the wall-mounted `<mob>_wall_head_front`, `<mob>_wall_head_left` and `_right` (or the matching `_skull` names). Player heads use the bundled Steve skin.

Banners are cropped to their top 16 px: `<color>_banner` for the standing front, `<color>_banner_left` and `_right` for its edge-on sides, `<color>_wall_banner_front` for the wall-mounted face, and `<color>_wall_banner_left` and `_right` for the wall mounts seen edge-on. The generator dyes the cloth with the vanilla banner color and does not generate patterned variants. Custom patterns are rendered on demand with the `bannerPatterns` option and keep the caller's output name.

Walls, fences, panes and bars get `_left`, `_right` and `_double` connection variants. The unconnected state keeps the plain block name (`iron_bars`, `oak_fence`). Wall arms use the low connection so the center post stands slightly higher. Beds are two halves only, `<color>_bed_foot` and `<color>_bed_head`. They have no front view. The head half uses the pillow texture. Coral wall fans come as `_left` and `_right`, seen from above because they are flat. The regular fan keeps its front view.

Double plants (sunflower, lilac, rose bush, peony, tall grass and large fern) come as `<block>_bottom` and `<block>_top`, the top seen from the east so the sunflower shows its flower. Logs, stripped logs, crimson and warped stems, and bamboo blocks keep the plain block name for the bark side and add `<block>_top` for the inner end grain. Cocoa renders every age as `cocoa_<age>_left|right|front`. Candles render one emoji per count, `candle_1` to `candle_4` (`<color>_candle_1` to `<color>_candle_4` for the dyed blocks).

The empty cauldron is `cauldron`, and its level 1 water state is `water_cauldron`. A few blocks are pinned to one readable view: `stonecutter_front`, the horizontal `tripwire`, and the flat front face of `trial_spawner`. Wall-mounted blocks and crystals (`wall_torch`, `soul_wall_torch`, `copper_wall_torch`, `tripwire_hook`, wall signs, wall banners, shelves, shelf mushrooms, amethyst clusters and buds, and ice crystals) name their side views from the side of the frame the model occupies, even when `facing` points the other way, so their `_left` and `_right` states are the reverse of other horizontal blocks. The generator picks which facing is `_left` from the rendered silhouettes, so packs that redraw a block's model follow the same rule. Anvils name the mirrored profile `<anvil>_front` and the end-on view `<anvil>_side`. Command blocks and unextended pistons name their horizontal sides by where the front/platform texture appears, which is opposite the blockstate `facing`. Copper bulbs name their unlit state `<block>_off`; the same suffix keeps the unlit logs as `campfire_off_front` and `campfire_off_side` while the lit campfires keep the plain direction names. Bells add `bell_left` and `bell_right` for the single-wall mount. `scaffolding_bottom` is the floating variant whose `bottom=true` state adds the bottom platform.

## Primary emojis

Each block id with an emoji has one primary emoji. The registry exposes the mapping:

```ts
const registry = buildEmojiRegistry(resolver);
registry.primaryEmojis; // ReadonlyMap<blockId, emojiName>
registry.primaryDefs(); // one EmojiDef per primary emoji
registry.primaryEmoji("oak_stairs"); // "oak_stairs_bottom_left"

registry.itemEmojis; // ReadonlyMap<itemId, emojiName>
registry.itemDefs(); // one EmojiDef per distinct item sprite emoji

// One primary emoji per block plus the remaining item sprites, deduplicated.
registry.select({ primary: true, items: true });

registry.itemEmoji("cauldron"); // "cauldron_item"
registry.itemEmoji("acacia_sapling"); // "acacia_sapling_item"
registry.itemEmoji("oak_stairs"); // "oak_stairs_bottom_left"
```

Item sprites are named after the item, with `_item` when the item also names a block (`apple`, `acacia_sapling_item`, `barrier_item`).

The policy: beds use `_head`; walls, fences, panes and bars use `_double`; doors use `_top_front`; stairs use `_bottom_left` (the L-shaped profile); slabs use `_bottom`; trapdoors use the open `_bottom_front`; amethyst clusters, buds and ice crystals use `_up`; wall heads, wall skulls and wall banners use `_left` (the left-edge mount); copper bulbs use `_off`; chains use `_horizontal`; rails use `_straight_top`, or `_straight_off_top` for powered, detector and activator rails; composter uses `_empty`; the remaining growing plants use `_mature`; bee nests and beehives use `_full`; cocoa uses `_2_front`; candles use `_4`; double plants use `_top`; rods use `_up`; wall torches and tripwire hooks use their `_left` view; mature crops use the plain block name; side-only blocks use `_left`; hoppers use `hopper_down`; redstone wire uses `redstone_dust_off`; repeaters and comparators use the right-facing delay-1 or compare-off variants; piston heads use `piston_head_right`. Otherwise the plain block name wins, then `_front`, then `_left`, then the first candidate. Attached pumpkin and melon stems use `_right`.

## Rendering rules

The generator never produces `back`, except for `observer_back`. Observer side variants follow the arrows rather than `facing`: `_left` and `_right` are horizontal arrow directions, and `_up` and `_down` are vertical arrow directions (the blockstate's `facing` is the opposite). Down-facing point blocks use `_down` (pistons, droppers, dispensers, hoppers). The registry skips a generated variant that selects the same model as an explicit definition, so the piston, observer and dropper families do not gain duplicates.

The generator renders redstone wire from the built-in inline pack in `redstone_dust_off` (power 0) and `redstone_dust_on` (power 15) as a left-to-right line from the side view, 3/16 of a block high so it stays visible from the side. The tints match vanilla redstone colors, and the top view shows the same line as `redstone_dust_off_top` and `redstone_dust_on_top` without a power indicator. The side views are emitted only when the resolved blockstate has side geometry, so skipping or disabling the inline pack leaves the top views. The generator renders pink petals, wildflowers and leaf litter from the top only.

Straight rails get a matching `<name>_top` view. Ascending rails only have side views because the slope is invisible from above, and rail item icons reuse the straight top emoji instead of adding duplicate sprites. Powered rails keep their `_on` side variants. Some look the same as `_off` because the side view hides the powered strip, while the top view carries the on/off difference.

`render-emojis --primary` clears `out/emojis` and writes only the primary set. `render-sheet emojis --primary` builds the corresponding contact sheet. Both the full and primary manifests include `"primaryEmojis": { "<block>": "<emoji>" }` and `"itemEmojis": { "<item>": "<emoji>" }`.
