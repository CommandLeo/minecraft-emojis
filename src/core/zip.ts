import StreamZip from "node-stream-zip";

export interface ZipReader {
  /** File entry names, in archive order. */
  readonly entries: readonly string[];
  has(name: string): boolean;
  read(name: string): Buffer | null;
  /** File names directly under `dir` (posix separators, no trailing slash). */
  list(dir: string): string[];
  close(): void;
}

/** Opens an archive once; entries are inflated on demand. */
export async function openZip(file: string): Promise<ZipReader> {
  const zip = new StreamZip({ file, storeEntries: true });
  await new Promise<void>((resolve, reject) => {
    zip.on("ready", resolve);
    zip.on("error", reject);
  });

  const entries = Object.values(zip.entries())
    .filter(entry => !entry.isDirectory)
    .map(entry => entry.name);
  const files = new Set(entries);
  const directories = new Map<string, string[]>();
  for (const name of entries) {
    const slash = name.lastIndexOf("/");
    const directory = slash === -1 ? "" : name.slice(0, slash);
    const filename = name.slice(slash + 1);
    const list = directories.get(directory);
    if (list) list.push(filename);
    else directories.set(directory, [filename]);
  }

  return {
    entries,
    has: name => files.has(name),
    read: name => (files.has(name) ? zip.entryDataSync(name) : null),
    list: directory => directories.get(directory.replace(/\/+$/, "")) ?? [],
    close: () => zip.close(),
  };
}
