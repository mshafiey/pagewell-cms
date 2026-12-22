import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { media, users } from "@pagewell/core/db";
import { createTestDeps, type TestDeps } from "@pagewell/core/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copyMediaFiles } from "./media-files.js";

const ID = "01J00000000000000000000001";
const KEY = "media/2026/01/01j00000000000000000000002.webp";
const SMALL_KEY = KEY.replace(".webp", "-480.webp");
const WEBP = Buffer.from("RIFF\x24\0\0\0WEBPVP8 ", "latin1");
let t: TestDeps;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "pagewell-media-"));
  t = await createTestDeps();
  const createdAt = t.clock.now();
  await t.deps.db.insert(users).values({ id: ID, username: "one", displayName: "One", createdAt });
  await t.deps.db.insert(media).values({
    ...{ id: ID, key: KEY, filename: "shelf.webp", mimeType: "image/webp", size: WEBP.length },
    ...{ variants: [480], uploadedBy: ID, createdAt },
  });
});
afterEach(() => rm(folder, { recursive: true }));

async function put(name: string, body: Uint8Array = WEBP) {
  const path = join(folder, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body);
  return path;
}

describe("copyMediaFiles", () => {
  it("copies the files of the library and names the missing ones; a second run only adds those", async () => {
    await put(KEY);
    expect(await copyMediaFiles(t.deps, folder)).toEqual({ copied: 1, missing: [SMALL_KEY], refused: [] });
    expect(t.storage.files.get(KEY)?.http.contentType).toBe("image/webp");
    await put(SMALL_KEY);
    expect(await copyMediaFiles(t.deps, folder)).toEqual({ copied: 1, missing: [], refused: [] });
  });

  it("refuses bytes of another type or size than the library says", async () => {
    await put(KEY, Buffer.concat([WEBP, Buffer.from("x")]));
    await put(SMALL_KEY, Buffer.from("%PDF-1.7\n"));
    expect(await copyMediaFiles(t.deps, folder)).toEqual({
      copied: 0,
      missing: [],
      refused: [`${KEY}: File size does not match`, `${SMALL_KEY}: File content does not match its type`],
    });
    expect(t.storage.files.size).toBe(0);
  });

  it("follows no link, to a file or to a folder", async () => {
    const outside = await put("private/file.webp");
    await put(`private/01/${KEY.split("/").at(-1)}`);
    await mkdir(join(folder, "site/media/2026"), { recursive: true });
    await symlink(join(folder, "private/01"), join(folder, "site/media/2026/01"));
    await symlink(outside, join(folder, "site", SMALL_KEY.split("/").at(-1) as string));
    const { copied, missing } = await copyMediaFiles(t.deps, join(folder, "site"));
    expect([copied, missing]).toEqual([0, [KEY, SMALL_KEY]]);
  });
});
