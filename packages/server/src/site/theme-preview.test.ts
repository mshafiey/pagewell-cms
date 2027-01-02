import { changeSite, createCategory, createPost, themePreviewToken, transitionPost } from "@pagewell/core";
import {
  type ContentType,
  createPluginRegistry,
  definePlugin,
  publishItem,
  saveItemDraft,
} from "@pagewell/core/plugins";
import { beforeAll, describe, expect, it } from "vitest";
import { addPage, addPost, doc, type TestSite, testSite } from "../public/public.test-utils.js";

// A visitor of the theme preview clicks through the site: every page has the draft theme, and no
// link opens the admin.

type Book = { title: string };
// A hand-written schema (the server package has no zod).
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as Book | null)?.title === "string"
      ? { success: true as const, data: v as Book }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};
let book: ContentType<Book> | undefined;
const plugins = createPluginRegistry([
  definePlugin({
    id: "shelf",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Shelf", what: "Books.", adds: "book pages.", icon: "grid" },
    permissions: [
      { permission: "shelf:edit", roles: ["owner"] },
      { permission: "shelf:publish", roles: ["owner"] },
    ],
    setup(ctx) {
      book = ctx.contentTypes.register({
        name: "book",
        label: "Books",
        fields,
        edit: "shelf:edit",
        publish: "shelf:publish",
        page: {
          base: "books",
          view: ({ item }) => ({ title: item.data.title, data: { title: item.data.title } }),
          template: "<h1>Book: {{item.title}}</h1>",
          list: {
            title: () => "All books",
            card: (item) => ({ title: item.data.title }),
            template: `<h1>{{list.title}}</h1>{{#items}}<a href="{{url}}">{{title}}</a>{{/items}}`,
          },
        },
      });
    },
  }),
]);

const LOOK = "Draft look";
const files = {
  "layout.html": `<header>${LOOK} {{#menus.main}}<a href="{{url}}">{{label}}</a>{{/menus.main}}{{>pw.languages}}</header><main>{{>body}}</main>`,
  "page.html": "<h1>{{page.title}}</h1>",
  "post.html": "<h1>{{post.title}}</h1>",
  "category.html": `<h1>{{category.name}}</h1>{{#posts}}<a href="{{url}}">{{title}}</a>{{/posts}}{{>pw.pager}}`,
  "search.html": "{{>pw.search}}",
  "not-found.html": "<p>Not here</p>",
  "theme.css": "body{margin:0}",
};

let site: TestSite;
let base = "";

beforeAll(async () => {
  site = await testSite(["en", "fa"], { plugins });
  const { deps, owner } = site;
  await site.call("PUT", "/api/admin/settings", { cookie: site.cookie, body: { plugins: { shelf: "on" } } });
  await addPage(site, "en", "about");
  const cat = await createCategory(deps, owner, {
    parentId: null,
    translations: [
      { locale: "en", name: "News", slug: "news" },
      { locale: "fa", name: "خبرها", slug: "خبرها" },
    ],
  });
  const both = await createPost(deps, owner, {
    categoryId: cat.id,
    translations: [
      { locale: "en", title: "First story", slug: "story", body: doc("a") },
      { locale: "fa", title: "داستان", slug: "داستان", body: doc("ب") },
    ],
  });
  await transitionPost(deps, owner, both.id, { to: "published" });
  for (let i = 0; i < 12; i++) await addPost(site, "en", `more-${i}`, { categoryId: cat.id });
  await addPost(site, "en", "hidden", { title: "Hidden words", categoryId: cat.id, draft: true });
  const made = await saveItemDraft(deps, owner, book as ContentType<Book>, {
    locale: "en",
    slug: "dune",
    data: { title: "Dune" },
  });
  await publishItem(deps, owner, book as ContentType<Book>, made.id);
  await changeSite(deps, owner, {
    changes: [{ op: "set_theme", theme: { name: "Draft", files } }],
    seen: { theme: "" },
  });
  const { token } = await themePreviewToken(deps, owner, site.platform.config.authSecret, "/en/");
  base = `/preview/theme/${token}`;
});

const open = async (address: string) => {
  const res = await site.call("GET", address);
  return { res, html: await res.text() };
};
const show = (path: string) => open(`${base}?path=${encodeURIComponent(path)}`);
const linksOf = (html: string) =>
  [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => (m[1] ?? "").replaceAll("&amp;", "&"));
/** Clicks the link whose page matches, as a browser resolves it. */
const click = (html: string, page: string) => {
  const link = linksOf(html).find((l) => decodeURI(new URLSearchParams(l).get("path") ?? "") === page);
  if (!link) throw new Error(`no link to ${page} in ${linksOf(html).join(" ")}`);
  return open(base + link);
};

describe("clicking through a theme preview", () => {
  it("goes from a category to a story, and with the language switch to the same story in the other language", async () => {
    const category = await show("/en/category/news/");
    expect(category.html).toContain("<h1>News</h1>");
    expect(category.html).not.toContain("Hidden words");
    const second = await click(category.html, "/en/category/news/2/");
    expect(second.html).toContain(LOOK);
    const story = await click(second.html, "/en/story/");
    expect(story.html).toContain("<h1>First story</h1>");
    const persian = await click(story.html, "/fa/داستان/");
    expect(persian.html).toContain("<h1>داستان</h1>");
    expect(persian.html).toContain('dir="rtl"');
    expect(persian.html).toContain(LOOK);
  });

  it("switches the language of a category", async () => {
    const { html } = await click((await show("/en/category/news/")).html, "/fa/category/خبرها/");
    expect(html).toContain("<h1>خبرها</h1>");
  });

  it("shows a plugin's list and item with the draft theme", async () => {
    const list = await show("/en/books/");
    expect(list.html).toContain("All books");
    const item = await click(list.html, "/en/books/dune/");
    expect(item.html).toContain("Book: Dune");
    expect(item.html).toContain(LOOK);
  });

  it("has no link that leaves the preview for the admin", async () => {
    for (const path of ["/en/", "/en/about/", "/en/story/", "/fa/", "/en/category/news/", "/en/nothing/"]) {
      const { html } = await show(path);
      expect(linksOf(html).length, path).toBeGreaterThan(0);
      for (const link of linksOf(html)) expect(link, path).toMatch(/^(?:\?path=|#|https:)/);
    }
  });

  it("says so, inside the preview, for an address it cannot draw", async () => {
    for (const path of ["/en/search/", "/rss-en.xml", "/posts"]) {
      const { res, html } = await show(path);
      expect(res.status, path).toBe(404);
      expect(html).toContain("not part of the preview");
      expect(linksOf(html)).toEqual(["?"]);
      expect(res.headers.get("content-security-policy")).toMatch(/sandbox allow-same-origin$/);
    }
    expect((await open(`${base}?`)).html).toContain(LOOK);
  });

  it("needs the link's token for every page, and ends after one hour", async () => {
    const wrong = await open(`${base}x?path=%2Fen%2Fstory%2F`);
    expect(wrong.res.status).toBe(404);
    expect(wrong.html).not.toContain("First story");
    site.platform.clock.advance(60 * 60 * 1000);
    expect((await show("/en/story/")).res.status).toBe(404);
  });
});

describe("a guest preview of one draft", () => {
  it("leads to the public site, not to the admin or another draft", async () => {
    const own = await testSite(["en"], { public: { siteOrigin: "https://site.test" } });
    const post = await addPost(own, "en", "soon", { draft: true });
    const made = await own.call("POST", "/api/admin/preview-links", {
      cookie: own.cookie,
      body: { kind: "post", id: post.id, locale: "en" },
    });
    const { path } = (await made.json()) as { path: string };
    const html = await (await own.call("GET", path, { origin: null })).text();
    expect(linksOf(html)).toContain("https://site.test/en/");
    for (const link of linksOf(html)) expect(link).toMatch(/^(?:https:\/\/site\.test\/|#)/);
    const other = await own.call("GET", `${path}?path=%2Fen%2F`, { origin: null });
    expect(await other.text()).toBe(html);
  });
});
