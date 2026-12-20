import { RATE_LIMITS } from "@pagewell/core/ports";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { bindingAssets } from "./assets.js";
import { workersKv } from "./kv.js";
import { type LocalSite, localSite } from "./local.test-utils.js";
import { r2Storage } from "./r2.js";
import { bindingRateLimiter, rateLimitBindingName } from "./rate-limit.js";

let site: LocalSite;
beforeAll(async () => {
  site = await localSite();
});
afterAll(() => site.dispose());

describe("r2Storage on local R2", () => {
  it("stores, lists, reads and deletes a file with its type", async () => {
    const storage = r2Storage(site.env.MEDIA);
    await storage.put("media/a.webp", new TextEncoder().encode("photo").buffer, {
      contentType: "image/webp",
    });
    const file = await storage.get("media/a.webp");
    expect(file?.contentType).toBe("image/webp");
    expect(await new Response(file?.body).text()).toBe("photo");
    expect((await storage.list("media/")).objects.map((o) => o.key)).toEqual(["media/a.webp"]);
    await storage.delete(["media/a.webp"]);
    expect(await storage.get("media/a.webp")).toBeNull();
  });
});

describe("workersKv on local KV", () => {
  it("keeps a value with a time to live and deletes it", async () => {
    const kv = workersKv(site.env.KV);
    await kv.put("k", "v", { expirationTtl: 60 });
    expect(await kv.get("k")).toBe("v");
    await kv.delete("k");
    expect(await kv.get("k")).toBeNull();
  });
});

describe("bindingRateLimiter", () => {
  it("asks the binding of each rule", async () => {
    const limit = vi.fn(async () => ({ success: false }));
    const env = Object.fromEntries(
      Object.keys(RATE_LIMITS).map((rule) => [`RL_${rule.toUpperCase()}`, { limit }]),
    );
    expect(await bindingRateLimiter(env).limit("auth", "192.0.2.1")).toEqual({ success: false });
    expect(limit).toHaveBeenCalledWith({ key: "192.0.2.1" });
  });

  it("works with the local bindings and stops at start when one is missing", async () => {
    expect((await bindingRateLimiter(site.env).limit("public", "x")).success).toBe(true);
    expect(() => bindingRateLimiter({})).toThrow(rateLimitBindingName("admin"));
  });
});

describe("bindingAssets", () => {
  it("reads files of the assets folder and of a sub-folder", async () => {
    expect(new TextDecoder().decode((await bindingAssets(site.env.ASSETS).read("ui.js")) ?? undefined)).toBe(
      "export {};\n",
    );
    expect(await bindingAssets(site.env.ASSETS, "admin/").read("index.html")).not.toBeNull();
    expect(await bindingAssets(site.env.ASSETS).read("missing.js")).toBeNull();
  });

  it("never asks for a path that leaves its folder or names a hidden file", async () => {
    const fetch = vi.fn(async () => new Response("x"));
    const assets = bindingAssets({ fetch }, "admin/");
    for (const path of ["../ui.js", "a/../../b", "/etc/hosts", ".env", "a/.hidden", "a\\b", "a?b", "a%2e"]) {
      expect(await assets.read(path), path).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
