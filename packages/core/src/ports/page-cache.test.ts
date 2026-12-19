import { describe, expect, it } from "vitest";
import { memoryPageCache } from "./page-cache.js";

const page = (url: string) => new Request(url);

describe("memoryPageCache", () => {
  it("returns a stored page by its URL, as often as asked", async () => {
    const cache = memoryPageCache();
    await cache.put(page("https://site.test/v1/about"), new Response("<h1>About</h1>"));
    expect(await (await cache.match(page("https://site.test/v1/about")))?.text()).toBe("<h1>About</h1>");
    expect(await (await cache.match(page("https://site.test/v1/about")))?.text()).toBe("<h1>About</h1>");
  });

  it("misses a URL with another site version", async () => {
    const cache = memoryPageCache();
    await cache.put(page("https://site.test/v1/about"), new Response("old"));
    expect(await cache.match(page("https://site.test/v2/about"))).toBeUndefined();
  });

  it("stores and matches GET requests only", async () => {
    const cache = memoryPageCache();
    const post = new Request("https://site.test/form", { method: "POST" });
    await expect(cache.put(post, new Response("x"))).rejects.toThrow(TypeError);
    expect(await cache.match(post)).toBeUndefined();
  });

  it("leaves the stored response readable after the caller reads its own", async () => {
    const cache = memoryPageCache();
    const res = new Response("body");
    await cache.put(page("https://site.test/"), res);
    expect(await res.text()).toBe("body");
    expect(await (await cache.match(page("https://site.test/")))?.text()).toBe("body");
  });
});
