import { SiteDataSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { userRoles, users } from "../../db/schema/index.js";
import { createTestDeps } from "../../testing/index.js";
import { startSandbox } from "../sandbox/sandbox.service.js";
import { testSamples } from "../sandbox/sandbox.test-utils.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { updateSettings } from "../settings/settings.service.js";
import { buildSiteData } from "./site-pages.js";
import { buildSiteView, liveSiteRows } from "./site-view.js";

const OWNER = "01J00000000000000000000001";
const owner: Actor = { type: "user", userId: OWNER, role: "owner" };

async function companySite() {
  const t = await createTestDeps();
  await t.deps.db
    .insert(users)
    .values({ id: OWNER, username: "owner", displayName: "Owner", createdAt: t.clock.now() });
  await t.deps.db.insert(userRoles).values({ userId: OWNER, roleId: "owner" });
  await updateSettings(t.deps, owner, { locales: ["en", "fa"] });
  await startSandbox(t.deps, owner, "company", testSamples);
  const { settings } = await loadStoredSettings(t.deps);
  return { t, rows: liveSiteRows(t.deps, settings) };
}

describe("buildSiteView", () => {
  it("falls back to the main language for one the site does not use, in a few queries", async () => {
    const { t, rows } = await companySite();
    const before = t.queries.length;
    const { site, localeOk } = await buildSiteView(t.deps, "de", rows, { origin: "https://example.com" });
    expect(localeOk).toBe(false);
    expect(site.ctx.locale).toBe("en");
    expect(site.ctx.menu.length).toBeGreaterThan(0);
    expect(t.queries.length - before).toBeLessThanOrEqual(4);
  });

  it("gives every menu word its address in the editor's preview", async () => {
    const { t, rows } = await companySite();
    const { site } = await buildSiteView(t.deps, "fa", rows, { origin: "https://example.com", pick: true });
    expect(site.ctx.menu[0]?.label).toMatch(/\uE000/);
  });
});

describe("buildSiteData", () => {
  it("gives the whole published site in one language, valid for its schema", async () => {
    const { t, rows } = await companySite();
    const data = await buildSiteData(t.deps, "fa", rows, { origin: "https://example.com" });
    expect(SiteDataSchema.parse(data)).toBeTruthy();
    expect(data.dir).toBe("rtl");
    expect(data.routes.filter((r) => r.type === "home")).toHaveLength(1);
    expect(data.posts.length).toBe(data.postCount);
    expect(data.pages.every((p) => p.sections.length > 0)).toBe(true);
  });
});
