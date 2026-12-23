import { describe, expect, it } from "vitest";
import { cloudflareApi } from "./cloudflare-api.js";
import { ACCOUNT, DOMAIN, fakeAccount } from "./cloudflare-api.test-utils.js";
import { checkDomain } from "./cloudflare-domain.js";

const check = (domain: string, there: Record<string, unknown> = {}) => {
  const { fetcher } = fakeAccount({ ...DOMAIN, ...there });
  return checkDomain(cloudflareApi("token", fetcher), { accountId: "acc", worker: "north", domain });
};
const usedBy = (service: string) => ({
  [`${ACCOUNT}/workers/domains`]: [{ hostname: "shop.test", service }],
});

describe("checkDomain", () => {
  it("takes a free domain and a name under it; mail records do not matter", async () => {
    await check("shop.test");
    await check("www.shop.test");
  });

  it("takes the domain that this site has already, with the record Cloudflare made for it", async () => {
    await check("shop.test", { ...usedBy("north"), "/zones/z/dns_records": [{ type: "AAAA" }] });
  });

  it("stops at a domain of another Worker", async () => {
    await expect(check("shop.test", usedBy("live"))).rejects.toThrow('belongs to the Worker "live"');
  });

  it("stops at a DNS record of another website", async () => {
    for (const type of ["A", "AAAA", "CNAME"])
      await expect(check("shop.test", { "/zones/z/dns_records": [{ type }] })).rejects.toThrow(`(${type})`);
  });

  it("stops at a route that would answer in place of the site", async () => {
    const route = (pattern: string) => ({ "/zones/z/workers/routes": [{ pattern, script: "live" }] });
    for (const pattern of ["shop.test/*", "*shop.test/*", "https://shop.test/a"])
      await expect(check("shop.test", route(pattern))).rejects.toThrow("Remove it first");
    await check("shop.test", route("*.shop.test/*"));
    await expect(check("www.shop.test", route("*.shop.test/*"))).rejects.toThrow("Remove it first");
  });

  it("stops when the domain is not in the account, or not active", async () => {
    await expect(check("other.test")).rejects.toThrow("is not in this Cloudflare account");
    const pending = { "/zones?name=shop.test": [{ id: "z", name: "shop.test", status: "pending" }] };
    await expect(check("shop.test", pending)).rejects.toThrow("not active in Cloudflare yet (pending)");
  });

  it("refuses what is no domain", async () => {
    for (const domain of [
      "shop",
      "https://shop.test",
      "Shop.test",
      "shop.test/x",
      "a.me.workers.dev",
      "shop..test",
    ])
      await expect(check(domain)).rejects.toMatchObject({ code: 2 });
  });
});
