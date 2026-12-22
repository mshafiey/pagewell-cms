import { aiAs, personAs, testPlugin } from "@pagewell/plugin-sdk/testing";
import { describe, expect, it } from "vitest";
import { analytics } from "./index.js";

const owner = personAs("owner");
const TOKEN = "0123456789abcdef0123456789abcdef";

async function setUp() {
  const t = await testPlugin(analytics);
  await t.turnOn();
  return t;
}

describe("analytics plugin", () => {
  it("returns the defaults (no counter) until saved", async () => {
    const t = await setUp();
    expect(await t.admin("GET", "/settings", { actor: owner })).toEqual({ values: { provider: "none" } });
  });

  it("gives the admin panel a settings form from its schema", async () => {
    const t = await setUp();
    expect(t.plugin.settingsFields.map((f) => [f.key, f.kind])).toEqual([
      ["provider", "choice"],
      ["token", "text"],
      ["measurementId", "text"],
    ]);
  });

  it("saves valid settings next to other plugins' settings", async () => {
    const t = await setUp();
    const body = { provider: "ga4", measurementId: "G-ABC123XYZ9" };
    expect(await t.admin("PUT", "/settings", { actor: owner, body })).toEqual({ values: body });
    expect(await t.admin("GET", "/settings", { actor: owner })).toEqual({ values: body });
  });

  it.each([
    { provider: "ga4", measurementId: '");alert(1)//' },
    { provider: "cloudflare", token: "short" },
    { provider: "ga4", measurementId: "G-ABC123XYZ9", extra: 1 },
    { provider: "other" },
    { provider: "cloudflare" },
    null,
  ])("rejects %j without saving", async (body) => {
    const t = await setUp();
    await expect(t.admin("PUT", "/settings", { actor: owner, body })).rejects.toMatchObject({
      code: "validation",
    });
    expect(await t.admin("GET", "/settings", { actor: owner })).toEqual({ values: { provider: "none" } });
  });

  it("only owners and admins, never the AI, may change it", async () => {
    const t = await setUp();
    const body = { provider: "cloudflare", token: "a".repeat(32) };
    for (const actor of [personAs("editor"), aiAs("owner")]) {
      await expect(t.admin("PUT", "/settings", { actor, body })).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("adds nothing to live pages until a counter with its id is saved", async () => {
    const t = await setUp();
    expect(await t.headTags()).toEqual([]);
  });

  it("adds the Cloudflare counter script with the site token", async () => {
    const t = await setUp();
    await t.admin("PUT", "/settings", { actor: owner, body: { provider: "cloudflare", token: TOKEN } });
    expect(await t.headTags()).toEqual([
      {
        kind: "script",
        src: "https://static.cloudflareinsights.com/beacon.min.js",
        defer: true,
        data: { "data-cf-beacon": `{"token":"${TOKEN}"}` },
      },
    ]);
  });

  it("adds only the site's own consent script for Google, never Google's script", async () => {
    const t = await setUp();
    const body = { provider: "ga4", measurementId: "G-ABC123XYZ9" };
    await t.admin("PUT", "/settings", { actor: owner, body });
    expect(await t.headTags()).toEqual([
      {
        kind: "script",
        src: "/api/public/plugins/analytics/scripts/consent.js",
        defer: true,
        data: { "data-measurement-id": "G-ABC123XYZ9" },
      },
    ]);
  });

  it("uses only the chosen counter when both ids are saved", async () => {
    const t = await setUp();
    const ids = { token: TOKEN, measurementId: "G-ABC123XYZ9" };
    await t.admin("PUT", "/settings", { actor: owner, body: { provider: "none", ...ids } });
    expect(await t.headTags()).toEqual([]);
    await t.admin("PUT", "/settings", { actor: owner, body: { provider: "cloudflare", ...ids } });
    expect(await t.headTags()).toHaveLength(1);
  });

  it("gives the AI a guide that names the settings as the form shows them", async () => {
    const t = await setUp();
    const text = t.plugin.guides.find((g) => g.id === "analytics-setup")?.text ?? "";
    expect(text).toContain(`"${t.plugin.about.name} settings"`);
    expect(text).toContain("site token");
    expect(text).toContain("measurement id");
  });
});
