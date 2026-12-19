import { describe, expect, it } from "vitest";
import { fixedClock } from "./clock.js";
import { memoryStorage } from "./storage.js";

const http = { contentType: "image/webp", cacheControl: "public, max-age=31536000, immutable" };
const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const text = async (body: ReadableStream | ArrayBuffer) => new Response(body).text();

describe("memoryStorage", () => {
  it("stores a file with its HTTP metadata and returns it", async () => {
    const storage = memoryStorage({ clock: fixedClock("2026-02-01T00:00:00.000Z") });
    await storage.put("media/a.webp", bytes(1, 2, 3), http);
    const file = await storage.get("media/a.webp");
    expect(file?.contentType).toBe("image/webp");
    expect(new Uint8Array(file?.body as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    expect(storage.files.get("media/a.webp")?.http).toEqual(http);
    expect(storage.files.get("media/a.webp")?.uploaded.toISOString()).toBe("2026-02-01T00:00:00.000Z");
  });

  it("reads a stream body to the end", async () => {
    const storage = memoryStorage();
    await storage.put("backups/x.json", new Response('{"ok":true}').body as ReadableStream, http);
    expect(await text((await storage.get("backups/x.json"))?.body as ArrayBuffer)).toBe('{"ok":true}');
  });

  it("returns null for a missing key", async () => {
    expect(await memoryStorage().get("media/none")).toBeNull();
  });

  it("keeps its own copy, so callers cannot change a stored file", async () => {
    const storage = memoryStorage();
    const body = bytes(7);
    await storage.put("k", body, http);
    new Uint8Array(body)[0] = 9;
    const first = (await storage.get("k"))?.body as ArrayBuffer;
    new Uint8Array(first)[0] = 9;
    expect(new Uint8Array((await storage.get("k"))?.body as ArrayBuffer)[0]).toBe(7);
  });

  it("deletes many keys in one call", async () => {
    const storage = memoryStorage();
    for (const key of ["a", "b", "c"]) await storage.put(key, bytes(1), http);
    await storage.delete(["a", "c", "missing"]);
    expect([...storage.files.keys()]).toEqual(["b"]);
  });

  it("lists keys under a prefix in key order, page by page", async () => {
    const storage = memoryStorage({ pageSize: 2 });
    for (const key of ["media/c", "media/a", "other/x", "media/b"]) await storage.put(key, bytes(1), http);
    const first = await storage.list("media/");
    expect(first.objects.map((o) => o.key)).toEqual(["media/a", "media/b"]);
    const second = await storage.list("media/", first.cursor);
    expect(second.objects.map((o) => o.key)).toEqual(["media/c"]);
    expect(second.cursor).toBeUndefined();
  });

  it("sets no cursor when everything fits on one page", async () => {
    const storage = memoryStorage({ pageSize: 2 });
    for (const key of ["a", "b"]) await storage.put(key, bytes(1), http);
    expect((await storage.list("")).cursor).toBeUndefined();
  });
});
