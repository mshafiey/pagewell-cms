import { platformData, renderPage, STARTER_LIVE } from "@pagewell/render";
import type { Locale } from "@pagewell/schemas";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { userRoles, users } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { startSandbox } from "../sandbox/sandbox.service.js";
import { sampleFiles } from "../sandbox/sandbox.test-utils.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { updateSettings } from "../settings/settings.service.js";
import { findLiveHomePage } from "./live.items.js";
import { pageBlocks } from "./page-doc.js";
import { livePageData } from "./site-pages.js";
import { buildSiteView, liveSiteRows } from "./site-view.js";

// The default sites (the personal and company samples), loaded as published rows and drawn with the
// starter theme, in one right-to-left and one left-to-right language. The CSS is checked apart, so the
// snapshots show the page itself.

const OWNER = "01J00000000000000000000001";
const owner: Actor = { type: "user", userId: OWNER, role: "owner" };
const ORIGIN = "https://example.com";

async function siteWithSample(template: "personal" | "company"): Promise<TestDeps> {
  const t = await createTestDeps();
  await t.deps.db
    .insert(users)
    .values({ id: OWNER, username: "owner", displayName: "Owner", createdAt: t.clock.now() });
  await t.deps.db.insert(userRoles).values({ userId: OWNER, roleId: "owner" });
  await updateSettings(t.deps, owner, { locales: ["en", "fa"] });
  await startSandbox(t.deps, owner, template, sampleFiles);
  return t;
}

async function homePage(t: TestDeps, locale: Locale) {
  const { settings } = await loadStoredSettings(t.deps);
  const rows = liveSiteRows(t.deps, settings);
  const home = (await findLiveHomePage(t.deps)).find((p) => p.locale === locale);
  if (!home) throw new Error(`no home page in ${locale}`);
  const { blocks, mediaIds } = pageBlocks(home.blocks ?? []);
  const { site } = await buildSiteView(t.deps, locale, rows, { origin: ORIGIN, extraMedia: mediaIds });
  const page = { id: home.id, title: home.title, url: site.ctx.links.home, isHome: true, blocks };
  const before = t.queries.length;
  const { site: full, data } = await livePageData(t.deps, site, rows, page);
  const queries = t.queries.length - before;
  const pw = platformData(full.ctx, `/${locale}/search/`);
  const seo = { title: home.title, path: page.url };
  return { html: renderPage(STARTER_LIVE, full, seo, "home", { ...data, pw }), queries };
}

/** The page without its CSS (checked once below), so a snapshot shows the markup. */
const withoutCss = (html: string) =>
  html.replace(/<style>[\s\S]*?<\/style>/, "<style>/* brand, platform and theme CSS */</style>");

for (const template of ["personal", "company"] as const) {
  describe(`the ${template} default site`, () => {
    let t: TestDeps;
    beforeAll(async () => {
      t = await siteWithSample(template);
    });

    for (const locale of ["fa", "en"] as const) {
      it(`draws the home page in ${locale} as in its snapshot`, async () => {
        const { html, queries } = await homePage(t, locale);
        expect(html).toContain(`<html lang="${locale}" dir="${locale === "fa" ? "rtl" : "ltr"}">`);
        expect(html).not.toMatch(/\{\{|undefined|\[object|NaN/);
        expect(queries).toBeLessThan(10);
        await expect(withoutCss(html)).toMatchFileSnapshot(`./__snapshots__/${template}.home.${locale}.html`);
      });
    }

    it("writes the brand, the platform CSS and the starter theme's CSS into the head", async () => {
      const { html } = await homePage(t, "en");
      const css = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? "";
      expect(css).toContain("--brand-accent:");
      expect(css).toContain(".fld,");
      expect(css).toContain("@media (min-width:720px)");
      expect(css).not.toContain("<");
    });
  });
}
