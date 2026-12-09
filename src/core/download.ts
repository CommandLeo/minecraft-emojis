import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { APP_VERSION } from "./config.ts";
import { startProgress } from "./log.ts";

const USER_AGENT = `minecraft-emojis/${APP_VERSION}`;

export interface FetchOptions {
  /** Name of the file shown next to the inline download progress bar. */
  item?: string;
  /** Expected content length, when the server does not send one. */
  total?: number;
  /** Lowercase or uppercase SHA1; a mismatch throws after the download. */
  expectedSha1?: string;
}

function sha1(buffer: Buffer): string {
  return crypto.createHash("sha1").update(buffer).digest("hex");
}

async function fetchBuffer(url: string, options: FetchOptions = {}): Promise<Buffer> {
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT },
  });
  if (!response.ok) {
    throw new Error(`failed to download ${url}: ${response.status} ${response.statusText}`);
  }

  const total = options.total ?? (Number(response.headers.get("content-length")) || 0);
  const progress = options.item
    ? startProgress({ label: "download", total, unit: "bytes", item: options.item, indent: 4 })
    : undefined;
  let buffer: Buffer;

  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      chunks.push(chunk);
      received += chunk.length;
      progress?.update(received);
    }
    buffer = Buffer.concat(chunks);
  } else {
    buffer = Buffer.from(await response.arrayBuffer());
    progress?.update(buffer.length);
  }
  progress?.done();

  if (options.expectedSha1) {
    const actual = sha1(buffer);
    if (actual.toLowerCase() !== options.expectedSha1.toLowerCase()) {
      throw new Error(`SHA1 mismatch for ${url}: expected ${options.expectedSha1}, got ${actual}`);
    }
  }
  return buffer;
}

export async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { "user-agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }
  return (await response.json()) as T;
}

/** Downloads to `<dest>.part-<pid>` first so an interrupted run never leaves a truncated cache file. */
export async function downloadFile(url: string, dest: string, options: FetchOptions = {}): Promise<void> {
  const buffer = await fetchBuffer(url, options);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  // The per-process name keeps two runs from writing the same partial file.
  const temporary = `${dest}.part-${process.pid}`;
  try {
    fs.writeFileSync(temporary, buffer);
    fs.renameSync(temporary, dest);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}
