import { createPage, emitSiteChanged, setHomePage, updatePost } from "@pagewell/core";
import { postPluginFields } from "@pagewell/core/db";
import { describe, expect, it } from "vitest";
import { addCategory, addPage, addPost, testSite } from "./public.test-utils.js";

describe("public site: feeds", () => {
  it("lists the sitemaps of the site's languages and their published addresses", async () => {
    const site = await testSite();
    await addCategory(site, "en", "news");
    await addPost(site, "en", "hello");
    await addPost(site, "en", "draft-one", { draft: true });
    const index = await (await site.call("GET", "/sitemap.xml")).text();
    expect(index).toContain("https://admin.example.test/sitemap-en.xml");
    expect(index).toContain("https://admin.example.test/sitemap-fa.xml");
    const res = await site.call("GET", "/sitemap-en.xml");
    expect(res.headers.get("content-type")).toBe("application/xml; charset=utf-8");
    const map = await res.text();
    expect(map).toContain("/en/hello/");
    expect(map).toContain("/en/category/news/");
    expect(map).not.toContain("draft-one");
  });

  it("dates each post and page with its last live change: lastmod in the sitemap, dateModified in JSON-LD", async () => {
    const site = await testSite(["fa"]);
    const post = await addPost(site, "fa", "baran", { title: "باران" });
    const first = await (await site.call("GET", "/fa/baran/")).text();
    expect(first).not.toContain("dateModified");
    site.platform.clock.advance(86_400_000);
    const edited = await updatePost(site.deps, site.owner, post.id, { tagIds: [] });
    const map = await (await site.call("GET", "/sitemap-fa.xml")).text();
    expect(map).toContain(`/fa/baran/</loc><lastmod>${edited.updatedAt}</lastmod>`);
    const page = await (await site.call("GET", "/fa/baran/")).text();
    expect(page).toContain(`"dateModified":"${edited.updatedAt}"`);
    // A plugin field saved later (a corrections note) changes the page: both dates follow it.
    site.platform.clock.advance(86_400_000);
    const noted = site.platform.clock.now();
    await site.deps.db
      .insert(postPluginFields)
      .values({ postId: post.id, pluginId: "notes", data: { note: "x" }, updatedAt: noted });
    await emitSiteChanged(site.deps, "content", site.owner); // as the fields save does on a live post
    const map2 = await (await site.call("GET", "/sitemap-fa.xml")).text();
    expect(map2).toContain(`/fa/baran/</loc><lastmod>${noted}</lastmod>`);
    const page2 = await (await site.call("GET", "/fa/baran/")).text();
    expect(page2).toContain(`"dateModified":"${noted}"`);
  });

  it("gives RSS per language and 404 for a language the site does not use", async () => {
    const site = await testSite(["en"]);
    await addPost(site, "en", "hello", { title: "Hello & welcome" });
    const rss = await (await site.call("GET", "/rss-en.xml")).text();
    expect(rss).toContain("<title>Hello &amp; welcome</title>");
    expect((await site.call("GET", "/rss-fa.xml")).status).toBe(404);
  });

  it("writes robots.txt with the AI switches and llms.txt while AI search is allowed", async () => {
    const site = await testSite(["en"]);
    await addPost(site, "en", "hello", { title: "Hello" });
    const robots = await (await site.call("GET", "/robots.txt")).text();
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toMatch(/User-agent: GPTBot\nDisallow: \//);
    expect(robots).toContain("Sitemap: https://admin.example.test/sitemap.xml");
    expect(await (await site.call("GET", "/llms.txt")).text()).toContain(
      "[Hello](https://admin.example.test/en/hello/)",
    );
    await site.call("PUT", "/api/admin/settings", {
      cookie: site.cookie,
      body: { aiAccess: { search: false, training: false } },
    });
    expect((await site.call("GET", "/llms.txt")).status).toBe(404);
  });

  it("lists the live pages of every language in llms.txt, the home page at its root", async () => {
    const site = await testSite(["en", "fa"]);
    const empty = await (await site.call("GET", "/llms.txt")).text();
    expect(empty).not.toContain("##"); // no heading over nothing
    const home = await addPage(site, "en", "welcome");
    await setHomePage(site.deps, site.owner, home.id);
    await addPage(site, "fa", "درباره");
    const draft = { locale: "en" as const, title: "Not yet", slug: "not-yet", blocks: [] };
    await createPage(site.deps, site.owner, { translations: [draft] });
    await addPost(site, "en", "hello", { title: "Hello" });
    const text = await (await site.call("GET", "/llms.txt")).text();
    const [, pages = "", posts = ""] = text.split("\n## ");
    const origin = "https://admin.example.test";
    expect(pages).toMatch(/^Pages\n/);
    expect(pages).toContain(`[Page welcome](${origin}/en/)`);
    expect(pages).toContain(`[Page درباره](${new URL("/fa/درباره/", origin).href})`);
    expect(posts).toContain(`Latest posts\n\n- [Hello](${origin}/en/hello/)`);
    expect(text).not.toContain("Not yet");
  });
});
