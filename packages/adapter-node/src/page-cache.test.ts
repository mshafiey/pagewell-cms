import { describe, expect, it } from "vitest";
import { lruPageCache } from "./page-cache.js";

const key = (path: string) => new Request(`https://page-cache.local/v1${path}`);
const page = (text: string, status = 200) =>
  new Response(text, { status, headers: { "content-type": "text/html" } });

describe("lruPageCache", () => {
  it("gives back a stored page with its status and headers", async () => {
    const cache = lruPageCache();
    await cache.put(key("/missing/"), page("not here", 404));
    const hit = await cache.match(key("/missing/"));
    expect(hit?.status).toBe(404);
    expect(hit?.headers.get("content-type")).toBe("text/html");
    expect(await hit?.text()).toBe("not here");
  });

  it("keeps at most maxEntries pages, dropping the least recently used", async () => {
    const cache = lruPageCache({ maxEntries: 2 });
    await cache.put(key("/a/"), page("a"));
    await cache.put(key("/b/"), page("b"));
    await cache.match(key("/a/"));
    await cache.put(key("/c/"), page("c"));
    expect(cache.size).toBe(2);
    expect(await cache.match(key("/b/"))).toBeUndefined();
    expect(await cache.match(key("/a/"))).toBeDefined();
  });

  it("stays under maxBytes however many unknown addresses are asked for", async () => {
    const cache = lruPageCache({ maxBytes: 100 });
    for (let i = 0; i < 50; i++) await cache.put(key(`/x${i}/`), page("0123456789", 404));
    expect(cache.size).toBe(10);
    await cache.put(key("/huge/"), page("y".repeat(101)));
    expect(await cache.match(key("/huge/"))).toBeUndefined();
  });

  it("stores and matches GET requests only", async () => {
    const cache = lruPageCache();
    await expect(cache.put(new Request("https://x.test/", { method: "POST" }), page("p"))).rejects.toThrow();
    await cache.put(key("/a/"), page("a"));
    expect(await cache.match(new Request(key("/a/").url, { method: "HEAD" }))).toBeUndefined();
  });
});
