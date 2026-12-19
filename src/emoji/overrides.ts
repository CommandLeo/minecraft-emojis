import type { PackResolver } from "#packs/resolver";

import { baseBlockNames } from "./generate.ts";
import { bannerDefs } from "./specials/banner.ts";
import { bellDefs } from "./specials/bell.ts";
import { chestDefs } from "./specials/chest.ts";
import { conduitDefs } from "./specials/conduit.ts";
import { copperGolemStatueDefs } from "./specials/copper-golem.ts";
import { dustDefs } from "./specials/dust.ts";
import { fluidDefs } from "./specials/fluid.ts";
import { noteBlockDefs } from "./specials/note-block.ts";
import { pistonSpecialDefs } from "./specials/piston.ts";
import { potDefs } from "./specials/pot.ts";
import { shieldDefs } from "./specials/shield.ts";
import { shulkerDefs } from "./specials/shulker.ts";
import { skullDefs } from "./specials/skulls.ts";
import { trialSpawnerDefs } from "./specials/trial-spawner.ts";
import type { EmojiDef } from "./types.ts";
import { connectionDefs } from "./variants/connections.ts";
import { campfireDefs, familyDefs, scaffoldingDefs } from "./variants/families.ts";
import { matureDefs } from "./variants/mature.ts";
import { redstoneDefs } from "./variants/redstone.ts";
import { hangingSignDefs } from "./variants/signs.ts";

/** Explicit definitions: directional variants, specific states and special models. */
export function overrideEmojiDefs(resolver: PackResolver): EmojiDef[] {
  const blocks = baseBlockNames(resolver);
  return [
    ...familyDefs(blocks, resolver),
    ...campfireDefs(resolver),
    ...scaffoldingDefs(resolver),
    ...connectionDefs(resolver),
    ...hangingSignDefs(resolver),
    ...matureDefs(),
    ...redstoneDefs(blocks),
    ...shulkerDefs(),
    ...chestDefs(),
    ...shieldDefs(),
    ...bellDefs(),
    ...fluidDefs(),
    ...dustDefs(resolver),
    ...pistonSpecialDefs(),
    ...noteBlockDefs(resolver),
    ...skullDefs(),
    ...potDefs(),
    ...bannerDefs(),
    ...trialSpawnerDefs(),
    ...conduitDefs(),
    ...copperGolemStatueDefs(),
  ];
}
