import type { SitePreviewQuery } from "@pagewell/schemas";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPage, transitionPage } from "../pages/pages.service.js";
import { getSitePreview } from "./preview.service.js";
import { changeSite, getSiteDraft, throwAwaySiteChanges } from "./site-draft.service.js";
import { ai, as, blockId, createSiteEnv, owner, type SiteEnv } from "./site-draft.test-utils.js";

let site: SiteEnv;
beforeAll(async () => {
  site = await createSiteEnv();
}, 30_000);
afterAll(() => site?.dispose());
beforeEach(async () => {
  if ((await getSiteDraft(site.deps, owner)).parts.length) await throwAwaySiteChanges(site.deps, owner);
});

const look = (query: Partial<SitePreviewQuery> = {}, actor = owner) =>
  getSitePreview(site.deps, actor, { page: "front", locale: "en", ...query });

describe("site preview", () => {
  it("is the website while nothing was changed", async () => {
    const { page, menus, brand, settings, pageSlugs } = await look();
    expect(page).toMatchObject({ id: site.home.id, isHome: true, title: "home" });
    expect(menus.main.map((i) => i.label)).toEqual(["Home", "About"]);
    expect(menus.footer).toEqual([]);
    expect(brand).toEqual(settings.brand);
    expect(settings.siteName[0]?.name).toBe("Example");
    expect(pageSlugs.size).toBe(0);
  });

  it("puts the changes of every part on top", async () => {
    const about = site.about.id;
    const { seen } = await look({ page: about });
    await site.change([
      { op: "set_texts", locale: "en", texts: { slogan: "Fresh" } },
      { op: "set_look", look: { accent: "#112233" } },
      { op: "set_page", page: about, locale: "en", fields: { slug: "who-we-are" } },
      {
        op: "set_section",
        page: about,
        section: blockId(20),
        locale: "en",
        path: "data.heading",
        value: "New",
      },
    ]);
    const now = await look({ page: about });
    expect(now.settings.siteTexts).toEqual([{ locale: "en", slogan: "Fresh" }]);
    expect(now.brand.look.accent).toBe("#112233");
    expect(now.page).toMatchObject({ slug: "who-we-are", isHome: false });
    expect(now.page?.blocks[0]).toMatchObject({ data: { heading: "New" } });
    expect(now.pageSlugs).toEqual(new Map([[about, "who-we-are"]]));
    expect(now.seen[`page:${about}`]).not.toBe(seen[`page:${about}`]);
    expect((await look({ page: about, locale: "fa" })).page?.blocks[0]).toMatchObject({
      data: { heading: "سلام" },
    });
  });

  it("names a section the same in every language, so a change finds it", async () => {
    const hero = (n: number, heading: string) => [
      { id: blockId(n), type: "hero" as const, data: { heading } },
    ];
    const page = await createPage(site.deps, owner, {
      translations: [
        { locale: "en", title: "Visit", slug: "visit-us", blocks: hero(70, "Hello") },
        { locale: "fa", title: "دیدار", slug: "visit-us", blocks: hero(71, "سلام") },
      ],
    });
    await transitionPage(site.deps, owner, page.id, { to: "published" });
    const query = { page: page.id, locale: "fa" as const };
    const { page: shown, seen } = await look(query);
    const [section = ""] = (shown?.blocks ?? []).map((b) => (b as { id: string }).id);
    const set = { op: "set_section" as const, page: page.id, section, locale: "fa" as const };
    await changeSite(site.deps, owner, { changes: [{ ...set, path: "data.heading", value: "درود" }], seen });
    expect((await look(query)).page?.blocks[0]).toMatchObject({ data: { heading: "درود" } });
    expect((await look({ ...query, locale: "en" })).page?.blocks[0]).toMatchObject({
      data: { heading: "Hello" },
    });
  });

  it("keeps sections paired by their ids, also in another order", async () => {
    const text = (n: number, body: string) => ({
      id: blockId(n),
      type: "hero" as const,
      data: { heading: body },
    });
    const page = await createPage(site.deps, owner, {
      translations: [
        { locale: "en", title: "Two", slug: "two-parts", blocks: [text(72, "A"), text(73, "B")] },
        { locale: "fa", title: "دو", slug: "two-parts", blocks: [text(73, "ب"), text(72, "الف")] },
      ],
    });
    await transitionPage(site.deps, owner, page.id, { to: "published" });
    const query = { page: page.id, locale: "fa" as const };
    const { seen } = await look(query);
    const set = { op: "set_section" as const, page: page.id, section: blockId(72), locale: "fa" as const };
    await changeSite(site.deps, owner, { changes: [{ ...set, path: "data.heading", value: "الف!" }], seen });
    expect((await look(query)).page?.blocks).toMatchObject([
      { data: { heading: "ب" } },
      { data: { heading: "الف!" } },
    ]);
  });

  it("shows a new page, and not a removed one", async () => {
    const id = "01JC0000000000000000000P09";
    await site.change([
      { op: "add_page", id, translations: [{ locale: "en", title: "Team", slug: "team", blocks: [] }] },
      { op: "remove_page", page: site.about.id },
    ]);
    expect((await look({ page: id })).page).toMatchObject({ title: "Team", isHome: false });
    const error = { code: "not_found" };
    await expect(look({ page: id, locale: "fa" })).rejects.toMatchObject(error);
    await expect(look({ page: site.about.id })).rejects.toMatchObject(error);
    expect((await look()).pageSlugs).toEqual(
      new Map([
        [site.about.id, null],
        [id, "team"],
      ]),
    );
  });

  it("is for the people who edit pages, and their AI", async () => {
    await expect(look({}, ai)).resolves.toBeDefined();
    await expect(look({}, as("editor"))).resolves.toBeDefined();
    await expect(look({}, as("author"))).rejects.toMatchObject({ code: "forbidden" });
  });
});
