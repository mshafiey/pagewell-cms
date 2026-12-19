import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { diskStorage } from "./storage.js";

const KEY = "media/2026/03/01jc0000000000000000000abc.png";
const PNG = { contentType: "image/png" };
const dirs: string[] = [];

async function store() {
  const dir = await mkdtemp(join(tmpdir(), "pw-storage-"));
  dirs.push(dir);
  return { dir, storage: diskStorage(dir) };
}

afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe("diskStorage", () => {
  it("keeps a file with its content type and deletes it", async () => {
    const { storage } = await store();
    await storage.put(KEY, new TextEncoder().encode("png").buffer, PNG);
    const file = await storage.get(KEY);
    expect(file?.contentType).toBe("image/png");
    expect(new TextDecoder().decode(file?.body as ArrayBuffer)).toBe("png");
    await storage.delete([KEY]);
    expect(await storage.get(KEY)).toBeNull();
  });

  it("takes a stream as the body and leaves no temporary file", async () => {
    const { dir, storage } = await store();
    await storage.put(KEY, new Response("streamed").body as ReadableStream, PNG);
    expect(await readdir(join(dir, "media/2026/03"))).toEqual([
      "01jc0000000000000000000abc.png",
      "01jc0000000000000000000abc.png.meta.json",
    ]);
  });

  it("lists keys under a prefix in order", async () => {
    const { storage } = await store();
    const other = "media/2026/03/01jc0000000000000000000abd.png";
    await storage.put(other, new ArrayBuffer(1), PNG);
    await storage.put(KEY, new ArrayBuffer(1), PNG);
    await storage.put("backups/weekly-1.json", new ArrayBuffer(1), { contentType: "application/json" });
    const page = await storage.list("media/");
    expect(page.objects.map((o) => o.key)).toEqual([KEY, other]);
    expect(page.objects[0]?.uploaded).toBeInstanceOf(Date);
    expect((await storage.list("media/", KEY)).objects.map((o) => o.key)).toEqual([other]);
  });

  it("refuses any key that is not one core writes, so no path leaves the folder", async () => {
    const { storage } = await store();
    for (const key of ["../outside.png", "media/../../x.png", "/etc/passwd", "media/2026/03/a.png", ".env"]) {
      await expect(storage.put(key, new ArrayBuffer(1), PNG), key).rejects.toThrow(RangeError);
      await expect(storage.get(key), key).rejects.toThrow(RangeError);
    }
    expect((await storage.list("../")).objects).toEqual([]);
  });
});
