import type { SiteSetupInput } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps } from "../content.test-utils.js";
import { registerSiteVersion } from "../live/site-version.js";
import { listMenus } from "../menus/menus.service.js";
import { countPages, createPage, listPages } from "../pages/pages.service.js";
import { registerSearchIndex } from "../search/search.index.js";
import { searchContent } from "../search/search.service.js";
import { getSettings } from "../settings/settings.service.js";
import { ensureFrontPage } from "./front-page.service.js";
import { type StartSamples, setupSite } from "./site-setup.service.js";

let t: TestDeps;
const owner = as("owner");
const input = (over: Partial<SiteSetupInput> = {}): SiteSetupInput => ({
  name: "Example Works",
  locales: ["en", "fa"],
  type: "company",
  samples: false,
  ...over,
});

beforeEach(async () => {
  t = await contentTestDeps();
  // The same hooks as a request, so their queries count too.
  registerSearchIndex(t.deps);
  registerSiteVersion(t.deps);
});

describe("site setup", () => {
  it("refuses everyone but the owner, and the owner's AI", async () => {
    for (const actor of [as("admin"), as("editor"), aiAs("owner")]) {
      await expect(setupSite(t.deps, actor, input())).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("saves the name and languages, the starting pages and a main menu per language, within the budget", async () => {
    t.queries.length = 0;
    await setupSite(t.deps, owner, input({ locales: ["fa", "en"] }));
    expect(t.queries.length).toBeLessThan(50);
    const { settings } = await getSettings(t.deps);
    expect(settings.locales).toEqual(["fa", "en"]);
    expect(settings.defaultLocale).toBe("fa");
    expect(settings.siteName).toEqual([
      { locale: "fa", name: "Example Works" },
      { locale: "en", name: "Example Works" },
    ]);
    expect(settings.construction).toBe(true);
    expect(await countPages(t.deps, owner)).toMatchObject({ draft: 0, published: 4 });
    const found = await searchContent(t.deps, { q: "Services", locale: "en" });
    expect(found.items.map((hit) => hit.type)).toContain("page");
    const menus = await listMenus(t.deps, owner);
    const en = menus.find((m) => m.key === "main" && m.locale === "en");
    expect(en?.items.map((i) => i.label)).toEqual(["Home", "Services", "About", "Contact"]);
    expect(en?.items[0]?.target).toEqual({ kind: "url", href: "/en/" });
    const fa = menus.find((m) => m.key === "main" && m.locale === "fa");
    expect(fa?.items.map((i) => i.label)).toEqual(["خانه", "خدمات", "درباره ما", "تماس"]);
    expect(await auditRows(t, "site.setup")).toHaveLength(1);
  });

  it("runs only once: the site has content afterwards", async () => {
    await setupSite(t.deps, owner, input({ type: "blog" }));
    await expect(setupSite(t.deps, owner, input())).rejects.toMatchObject({ code: "conflict" });
  });

  it("hands sample content to the given starter and leaves construction off", async () => {
    const started: string[] = [];
    const start: StartSamples = async (_deps, _actor, type) => void started.push(type);
    await setupSite(t.deps, owner, input({ samples: true }), start);
    expect(started).toEqual(["company"]);
    expect((await getSettings(t.deps)).settings.construction).toBeUndefined();
    expect(await countPages(t.deps, owner)).toMatchObject({ published: 0 });
  });

  it("refuses samples when no sample starter is given", async () => {
    await expect(setupSite(t.deps, owner, input({ samples: true }))).rejects.toMatchObject({
      code: "conflict",
    });
  });
});

describe("the front page", () => {
  const homes = async () =>
    (await listPages(t.deps, owner, { limit: 50, trashed: "false", ai: "false" })).items.filter(
      (p) => p.isHome,
    );

  it("comes with the setup, empty and live, and is not made twice", async () => {
    await setupSite(t.deps, owner, input());
    const [home] = await homes();
    expect(home).toMatchObject({ status: "published" });
    expect(home?.translations.map((x) => [x.title, x.blocks])).toEqual([
      ["Home", []],
      ["خانه", []],
    ]);
    expect(await ensureFrontPage(t.deps, owner)).toEqual({ id: home?.id });
    expect(await homes()).toHaveLength(1);
  });

  it("is made for a site without one, also when other pages have its address", async () => {
    for (const slug of ["home", "home-2"]) {
      const translations = [{ locale: "en" as const, title: "Other", slug, blocks: [] }];
      await createPage(t.deps, owner, { translations }, { publish: true });
    }
    t.queries.length = 0;
    const { id } = await ensureFrontPage(t.deps, owner);
    const [home] = await homes();
    expect(home?.id).toBe(id);
    expect(home?.translations.find((x) => x.locale === "en")?.slug).toBe("home-3");
    expect(t.queries.length).toBeLessThan(50);
  });

  it("is made only by who may publish", async () => {
    await expect(ensureFrontPage(t.deps, as("author"))).rejects.toMatchObject({ code: "forbidden" });
  });
});
