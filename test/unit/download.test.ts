import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { downloadFile } from "#core/download";

const body = Buffer.from("minecraft-emojis");
const tempDirs: string[] = [];
let server: ReturnType<typeof Bun.serve>;
let origin = "";

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch(request) {
      return new URL(request.url).pathname === "/missing" ? new Response("no", { status: 404 }) : new Response(body);
    },
  });
  origin = `http://127.0.0.1:${server.port}`;
});

afterAll(() => {
  server.stop(true);
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

function destination(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "minecraft-emojis-download-"));
  tempDirs.push(dir);
  return path.join(dir, "pack.zip");
}

describe("downloads", () => {
  test("writes the file after the hash matches and leaves no partial file", async () => {
    const file = destination();
    const sha1 = crypto.createHash("sha1").update(body).digest("hex");
    await downloadFile(`${origin}/pack`, file, { expectedSha1: sha1 });
    expect(fs.readFileSync(file).toString()).toBe(body.toString());
    expect(fs.existsSync(`${file}.part-${process.pid}`)).toBe(false);
  });

  test("a hash mismatch throws before writing", async () => {
    const file = destination();
    await expect(downloadFile(`${origin}/pack`, file, { expectedSha1: "0".repeat(40) })).rejects.toThrow(
      /SHA1 mismatch/,
    );
    expect(fs.existsSync(file)).toBe(false);
    expect(fs.existsSync(`${file}.part-${process.pid}`)).toBe(false);
  });

  test("a failed response throws", async () => {
    const file = destination();
    await expect(downloadFile(`${origin}/missing`, file)).rejects.toThrow(/404/);
    expect(fs.existsSync(file)).toBe(false);
  });
});
