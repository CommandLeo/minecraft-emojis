import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import envPaths from "env-paths";

const APP_CACHE_NAME = "minecraft-data";

/** OS user cache directory, e.g. `~/.cache/minecraft-data` on Linux. */
export function userCacheDir(): string {
  // suffix "" keeps the folder itself, instead of appending the Node.js suffix.
  return envPaths(APP_CACHE_NAME, { suffix: "" }).cache;
}

/** Everything downloaded or cached for a run lives under one cache directory. */
export class Cache {
  readonly dir: string;
  readonly temporary: boolean;

  constructor(dir: string, temporary = false) {
    this.dir = path.resolve(dir);
    this.temporary = temporary;
  }

  file(...parts: string[]): string {
    return path.join(this.dir, ...parts);
  }
}

/** A fresh cache that is removed when the process exits. */
export function temporaryCache(): Cache {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `${APP_CACHE_NAME}-`));
  const remove = () => fs.rmSync(dir, { recursive: true, force: true });
  process.once("exit", remove);
  // Node does not emit "exit" for the default signal handlers, so clean up explicitly.
  for (const [signal, code] of [
    ["SIGINT", 130],
    ["SIGTERM", 143],
  ] as const) {
    process.once(signal, () => {
      remove();
      process.exit(code);
    });
  }
  return new Cache(dir, true);
}

export function readJson<T>(file: string): T | undefined {
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as T;
  } catch {
    return undefined;
  }
}

export function writeJson(file: string, data: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, "utf-8");
}
