# Resource packs and cache

## Default stack

1. Redstone Dust (`redstone-dust`, built-in inline pack) gives redstone wire a thicker 3/16-block-high line for better side visibility, using vanilla-faithful power colors. It comes first, so the resolver uses its `redstone_wire` blockstate instead of Redstone Tweaks' version.
2. 3D Rails (`rails-3d`, Modrinth) gives rails actual geometry.
3. Redstone Tweaks (`redstone-tweaks`, Modrinth) supplies selected redstone models: pistons and sticky pistons, droppers and dispensers, observers, cauldrons, composters, note blocks (base textures/item without the note overlay), hoppers, repeaters and comparators, and levers. Everything else stays vanilla, including outlined concrete and wool, the custom iron door, lectern, daylight detector and jukebox.
4. Vanilla (the latest full release by default) is the base pack and the source of the block list.

Pack priority follows array order. The first pack containing an asset is used. The defaults live in `src/core/config.ts`. Modrinth packs are unpinned. On first use the resolver picks the newest published version that lists the selected Minecraft version. For a snapshot it tries the snapshot, then the full release the snapshot leads to, then the closest earlier release. The choice is cached, so later runs keep using it; pass `--refresh-packs` to re-resolve against Modrinth and pick up a newer release. An already cached version is reused, so a refresh only downloads what changed. Pass `--pack redstone-tweaks=modrinth:redstone-tweaks@2.5.6` to override that default pack with a pinned version. `list-packs` warns when the chosen pack does not list the selected version, naming the highest version it does list.

The default packs (one built-in inline pack and two Modrinth packs) are exported as `DEFAULT_RESOURCE_PACKS`; library callers can pass `packs` to `ensurePacks` to replace them, and vanilla is always appended as the base pack. `--pack name=source` adds a pack from `modrinth:project[@version]` or `dir:path`; new names are placed ahead of the defaults in CLI order, while reusing one of those default names replaces it in place; `vanilla` is reserved for the appended base pack and duplicate pack names are rejected. `--no-default-packs` drops the default resource packs; explicit `--pack` entries stay, and vanilla is still appended. `--enable pack:path` limits a pack to the matching asset paths or `*` globs, and `--disable pack:path` removes matches; when both are present, `disable` still wins. An empty allowlist (`enable: []`) allows no assets from that pack. `--skip-pack name` also works for any named pack.

The resolver reuses a cached pack even when it does not list the selected Minecraft version. The command warns and renders anyway. Pass `--refresh-packs` to look for a newer version.

## Cache

The cache lives in the OS user cache directory by default:

| OS      | Path                                                          |
| ------- | ------------------------------------------------------------- |
| Linux   | `$XDG_CACHE_HOME/minecraft-data` or `~/.cache/minecraft-data` |
| macOS   | `~/Library/Caches/minecraft-data`                             |
| Windows | `%LOCALAPPDATA%\minecraft-data\Cache`                         |

Pass `-c .cache` to keep it beside the project instead. `--no-cache` downloads into a temporary directory that is removed when the command exits; it wins over `-c`.

```text
<cache>/
  version_manifest_v2.json
  jars/<version>/client.jar
  jars/<version>/client.jar.sha1
  packs/<modrinth-project>/<version>/pack.zip
  packs/<modrinth-project>/<version>/source.json
```

The generator takes the client JAR from Mojang, verifies its SHA1, records that hash beside the jar, and checks it again before reusing a cached jar, then reads the JAR directly as the vanilla resource pack, so it extracts no assets. Packs stay zipped the same way. The generator selects Modrinth files by project slug and resolved version, verifies them, and reads them from the archive. Each cached pack keeps a `source.json` with the project, version, URL, hash and game versions, so version selection works without the API. The generator writes nothing outside the cache and `out/`.

Jars live at the same `jars/<version>/client.jar` path used by [minecraft-data-extraction](https://github.com/CommandLeo/minecraft-data-extraction), and both default to the same `minecraft-data` cache root, so the generator downloads the client JAR once and reuses it.

The resolver refreshes the version manifest for `latest`, `release` and `snapshot` at most once an hour. It uses a cached copy if the refresh fails. A concrete version reuses the cached copy, and the resolver refreshes the cache once when that id is missing.

The generator ignores pack overlays. The default packs only ship empty overlay folders.
