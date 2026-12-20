import { aiAs, personAs, testPlugin } from "@pagewell/plugin-sdk/testing";
import { describe, expect, it } from "vitest";
import { analytics } from "./index.js";

const owner = personAs("owner");

async function setUp() {
  const t = await testPlugin(analytics);
  await t.turnOn();
  return t;
}

describe("analytics plugin", () => {
  it("returns null settings until saved", async () => {
    const t = await setUp();
    expect(await t.admin("GET", "/settings", { actor: owner })).toEqual({ settings: null });
  });

  it("saves valid settings next to other plugins' settings", async () => {
    const t = await setUp();
    const body = { provider: "ga4", measurementId: "G-ABC123XYZ9" };
    expect(await t.admin("PUT", "/settings", { actor: owner, body })).toEqual({ settings: body });
    expect(await t.admin("GET", "/settings", { actor: owner })).toEqual({ settings: body });
  });

  it.each([
    { provider: "ga4", measurementId: '");alert(1)//' },
    { provider: "cloudflare", token: "short" },
    { provider: "ga4", measurementId: "G-ABC123XYZ9", extra: 1 },
    { provider: "other" },
    null,
  ])("rejects %j without saving", async (body) => {
    const t = await setUp();
    await expect(t.admin("PUT", "/settings", { actor: owner, body })).rejects.toMatchObject({
      code: "validation",
    });
    expect(await t.admin("GET", "/settings", { actor: owner })).toEqual({ settings: null });
  });

  it("only owners and admins, never the AI, may change it", async () => {
    const t = await setUp();
    const body = { provider: "cloudflare", token: "a".repeat(32) };
    for (const actor of [personAs("editor"), aiAs("owner")]) {
      await expect(t.admin("PUT", "/settings", { actor, body })).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("adds the Cloudflare counter script to live pages while it is on, and nothing for GA4", async () => {
    const t = await setUp();
    expect(await t.headTags()).toEqual([]);
    const token = "0123456789abcdef0123456789abcdef";
    await t.admin("PUT", "/settings", { actor: owner, body: { provider: "cloudflare", token } });
    expect(await t.headTags()).toEqual([
      {
        kind: "script",
        src: "https://static.cloudflareinsights.com/beacon.min.js",
        defer: true,
        data: { "data-cf-beacon": `{"token":"${token}"}` },
      },
    ]);
    await t.admin("PUT", "/settings", {
      actor: owner,
      body: { provider: "ga4", measurementId: "G-ABC123XYZ9" },
    });
    expect(await t.headTags()).toEqual([]);
  });
});
