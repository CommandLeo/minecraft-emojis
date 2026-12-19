import type { InlinePackSource } from "#core/config";

import type { PackFiles } from "./package.ts";

/** In-memory resource pack files for an inline pack spec. */
export function inlinePackFiles(source: InlinePackSource): PackFiles {
  const files = new Map<string, Buffer>();
  for (const [relative, content] of Object.entries(source.files)) {
    files.set(relative, Buffer.from(content));
  }
  return {
    read(relative) {
      return files.get(relative) ?? null;
    },
    list(relativeDir) {
      const prefix = `${relativeDir}/`;
      return [...files.keys()]
        .filter(path => path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
        .map(path => path.slice(prefix.length));
    },
    meta: () => source.meta,
  };
}
