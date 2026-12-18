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
  private cleanup: (() => void) | undefined;

  constructor(dir: string, temporary = false) {
    this.dir = path.resolve(dir);
    this.temporary = temporary;
  }

  file(...parts: string[]): string {
    return path.join(this.dir, ...parts);
  }

  onDispose(cleanup: () => void): void {
    this.cleanup = cleanup;
  }

  dispose(): void {
    const cleanup = this.cleanup;
    this.cleanup = undefined;
    cleanup?.();
  }
}

const temporaryDirs = new Set<string>();
let tempHandlersInstalled = false;

function removeTemporaryDirs(): void {
  for (const dir of temporaryDirs) fs.rmSync(dir, { recursive: true, force: true });
  temporaryDirs.clear();
}

const onExit = () => removeTemporaryDirs();

function handleSignal(signal: "SIGINT" | "SIGTERM", code: number, handler: () => void): void {
  const hasHostHandler = process.listeners(signal).some(listener => listener !== handler);
  if (hasHostHandler) return;
  removeTemporaryDirs();
  uninstallTempHandlers();
  process.exit(code);
}

const onSigint = () => handleSignal("SIGINT", 130, onSigint);
const onSigterm = () => handleSignal("SIGTERM", 143, onSigterm);

function installTempHandlers(): void {
  if (tempHandlersInstalled) return;
  tempHandlersInstalled = true;
  process.on("exit", onExit);
  process.prependListener("SIGINT", onSigint);
  process.prependListener("SIGTERM", onSigterm);
}

function uninstallTempHandlers(): void {
  if (!tempHandlersInstalled) return;
  tempHandlersInstalled = false;
  process.off("exit", onExit);
  process.off("SIGINT", onSigint);
  process.off("SIGTERM", onSigterm);
}

function registerTemporaryDir(dir: string): () => void {
  temporaryDirs.add(dir);
  installTempHandlers();
  return () => {
    temporaryDirs.delete(dir);
    fs.rmSync(dir, { recursive: true, force: true });
    if (temporaryDirs.size === 0) uninstallTempHandlers();
  };
}

/** A fresh cache that is removed on dispose or when the process exits. */
export function temporaryCache(): Cache {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `${APP_CACHE_NAME}-`));
  const cache = new Cache(dir, true);
  cache.onDispose(registerTemporaryDir(dir));
  return cache;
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
