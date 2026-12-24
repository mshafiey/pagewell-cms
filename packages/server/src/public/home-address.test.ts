import { createMenu, createPage, setHomePage, updateSettings } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { addPage, type TestSite, testSite } from "./public.test-utils.js";

const text = async (site: TestSite, path: string) => (await site.call("GET", path)).text();

/** A site in two languages whose home page has the slugs `welcome` and `khane`. */
async function siteWithHome() {
  const site = await testSite(["en", "fa"]);
  const { deps, owner } = site;
  const blocks = (heading: string) => [{ id: deps.ids.newId(), type: "hero", data: { heading } }];
  const home = await createPage(
    deps,
    owner,
    {
      translations: [
        { locale: "en", title: "Welcome", slug: "welcome", blocks: blocks("Hello visitors") },
        { locale: "fa", title: "خانه", slug: "khane", blocks: blocks("سلام") },
      ],
    },
    { publish: true },
  );
  await setHomePage(deps, owner, home.id);
  return { site, home };
}

describe("the home page has one address, the root of its language", () => {
  it("sends its slug there, in every language, and lets browsers forget it soon", async () => {
    const { site } = await siteWithHome();
    for (const [slug, root] of [
      ["/en/welcome/", "/en/"],
      ["/fa/khane/", "/fa/"],
    ] as const) {
      const res = await site.call("GET", slug);
      expect(res.status).toBe(301);
      expect(res.headers.get("location")).toBe(root);
      expect(res.headers.get("cache-control")).toBe("public, max-age=300");
      const home = await text(site, root);
      expect(home).toContain(`<link rel="canonical" href="https://admin.example.test${root}">`);
      expect(home).not.toContain(slug);
    }
  });

  it("sends the word `home` there too, unless a page has that address", async () => {
    const { site } = await siteWithHome();
    const moved = await site.call("GET", "/fa/home/");
    expect([moved.status, moved.headers.get("location")]).toEqual([301, "/fa/"]);
    await addPage(site, "en", "home");
    expect((await site.call("GET", "/en/home/")).status).toBe(200);
  });

  it("answers not found for a language the site no longer has", async () => {
    const { site } = await siteWithHome();
    await updateSettings(site.deps, site.owner, { locales: ["en"] });
    expect((await site.call("GET", "/fa/khane/")).status).toBe(404);
  });

  it("draws the page at its slug again when another page is the home page", async () => {
    const { site } = await siteWithHome();
    const other = await addPage(site, "en", "start");
    await setHomePage(site.deps, site.owner, other.id);
    expect((await site.call("GET", "/en/welcome/")).status).toBe(200);
    expect((await site.call("GET", "/en/start/")).headers.get("location")).toBe("/en/");
  });

  it("is in the sitemap once, without its slug", async () => {
    const { site } = await siteWithHome();
    await addPage(site, "en", "about");
    const map = await text(site, "/sitemap-en.xml");
    expect(map.match(/<loc>[^<]*/g)).toEqual([
      "<loc>https://admin.example.test/en/",
      "<loc>https://admin.example.test/en/about/",
    ]);
  });

  it("is linked at the root by menus and search", async () => {
    const { site, home } = await siteWithHome();
    await createMenu(site.deps, site.owner, {
      key: "main",
      locale: "fa",
      items: [{ label: "آغاز", target: { kind: "page", id: home.id }, children: [] }],
    });
    const root = await text(site, "/fa/");
    expect(root).toMatch(/<a href="\/fa\/"[^>]*>آغاز/);
    const found = await text(site, `/en/search/?q=${encodeURIComponent("visitors")}`);
    expect(found).toContain('href="/en/"');
    expect(found).not.toContain("/en/welcome/");
  });
});
