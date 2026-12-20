import { pageTranslations } from "@pagewell/core/db";
import {
  type ContentType,
  createPluginRegistry,
  definePlugin,
  publishItem,
  saveItemDraft,
  unpublishItem,
} from "@pagewell/core/plugins";
import type { Locale } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { addPage, type TestSite, testSite } from "./public.test-utils.js";

// Public pages of plugin content types (ADR 0042).

type Book = { title: string; author?: string };
// A hand-written schema (the server package has no zod).
const fields = {
  safeParse: (v: unknown) => {
    const { title, author } = (v ?? {}) as Partial<Book>;
    return typeof title === "string"
      ? { success: true as const, data: { title, ...(typeof author === "string" && { author }) } }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } };
  },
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
      { permission: "shelf:edit", roles: ["owner", "editor"] },
      { permission: "shelf:publish", roles: ["owner", "editor"] },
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
          view: ({ item }) => ({
            title: item.data.title,
            description: `A book by ${item.data.author ?? "someone"}`,
            data: { title: item.data.title, author: item.data.author },
          }),
          template: `<article class="shelf-book"><h1>{{item.title}}</h1><p>{{item.author}}</p></article>`,
          css: ".shelf-book { padding-inline: 1rem; }",
          list: {
            title: () => "All books",
            card: (item) => ({ title: item.data.title }),
            template: `<h1>{{list.title}}</h1><ul>{{#items}}<li><a href="{{url}}">{{title}}</a></li>{{/items}}</ul>{{>pw.pager}}`,
            perPage: 2,
          },
          sitemap: true,
          search: (data) => ({ title: data.title, text: data.author ?? "" }),
        },
      });
    },
  }),
]);
const type = book as ContentType<Book>;

async function addBook(s: TestSite, slug: string, data: Book, publish = true, locale: Locale = "en") {
  const made = await saveItemDraft(s.deps, s.owner, type, { locale, slug, data });
  if (publish) await publishItem(s.deps, s.owner, type, made.id);
  return made;
}

async function shelfSite(on = true) {
  const s = await testSite(["en", "fa"], { plugins });
  if (on)
    await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { shelf: "on" } } });
  return s;
}

describe("public site: plugin item pages", () => {
  it("draws a published item with the plugin's template, CSS and the page's SEO tags", async () => {
    const s = await shelfSite();
    await addBook(s, "dune", { title: "Dune", author: "F. H." });
    const res = await s.call("GET", "/en/books/dune/");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<article class="shelf-book"><h1>Dune</h1><p>F. H.</p></article>');
    expect(html).toContain(".shelf-book { padding-inline: 1rem; }");
    expect(html).toContain("<title>Dune");
    expect(html).toMatch(/<link rel="canonical" href="[^"]*\/en\/books\/dune\/"/);
    expect(html).toContain('property="og:title" content="Dune');
    expect(html).toContain("A book by F. H.");
  });

  it("is a 404 for a draft, an unknown slug, another language and while the plugin is off", async () => {
    const s = await shelfSite(false);
    await addBook(s, "dune", { title: "Dune" });
    await addBook(s, "secret", { title: "Not yet" }, false);
    expect((await s.call("GET", "/en/books/dune/")).status).toBe(404);
    await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { shelf: "on" } } });
    const draft = await s.call("GET", "/en/books/secret/");
    expect(draft.status).toBe(404);
    expect(await draft.text()).not.toContain("Not yet");
    expect((await s.call("GET", "/en/books/nothing/")).status).toBe(404);
    expect((await s.call("GET", "/fa/books/dune/")).status).toBe(404);
  });

  it("prints an item's title as text: a script tag never runs", async () => {
    const s = await shelfSite();
    await addBook(s, "bad", { title: "<script>alert(1)</script>" });
    const html = await (await s.call("GET", "/en/books/bad/")).text();
    expect(html).toContain("<h1>&lt;script&gt;alert(1)&lt;/script&gt;</h1>");
    expect(html).not.toContain("<script>alert(1)");
  });

  it("pages the list, and a page past the end is a 404", async () => {
    const s = await shelfSite();
    for (const slug of ["a", "b", "c", "d", "e"]) await addBook(s, slug, { title: `Book ${slug}` });
    const first = await (await s.call("GET", "/en/books/")).text();
    expect(first).toContain("<h1>All books</h1>");
    expect(first.match(/<li>/g)).toHaveLength(2);
    expect(first).toContain('href="/en/books/2/"');
    const third = await s.call("GET", "/en/books/3/");
    expect(third.status).toBe(200);
    expect((await third.text()).match(/<li>/g)).toHaveLength(1);
    expect((await s.call("GET", "/en/books/4/")).status).toBe(404);
  });

  it("serves the core page of the same address while the plugin is off", async () => {
    const s = await shelfSite(false);
    // A page that had the address before the plugin came: a new page may not take it.
    await addPage(s, "en", "reading", "Our reading room");
    await s.deps.db.update(pageTranslations).set({ slug: "books" }); // the site's only page
    expect(await (await s.call("GET", "/en/books/")).text()).toContain("Our reading room");
  });

  it("shows a change after publish and is gone after unpublish, even from the page cache", async () => {
    const s = await shelfSite();
    const made = await addBook(s, "dune", { title: "Dune" });
    await s.call("GET", "/en/books/dune/");
    await s.platform.background.settle();
    expect((await s.call("GET", "/en/books/dune/")).headers.get("x-cache")).toBe("hit");
    await saveItemDraft(s.deps, s.owner, type, {
      id: made.id,
      locale: "en",
      slug: "dune",
      data: { title: "Dune II" },
    });
    expect(await (await s.call("GET", "/en/books/dune/")).text()).toContain("<h1>Dune</h1>");
    await publishItem(s.deps, s.owner, type, made.id);
    const changed = await s.call("GET", "/en/books/dune/");
    expect(changed.headers.get("x-cache")).toBeNull();
    expect(await changed.text()).toContain("<h1>Dune II</h1>");
    await s.platform.background.settle();
    await unpublishItem(s.deps, s.owner, type, made.id);
    expect((await s.call("GET", "/en/books/dune/")).status).toBe(404);
  });

  it("lists the items in the sitemap of their language only when the plugin is on", async () => {
    const s = await shelfSite(false);
    await addBook(s, "dune", { title: "Dune" });
    expect(await (await s.call("GET", "/sitemap-en.xml")).text()).not.toContain("/en/books/dune/");
    await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { shelf: "on" } } });
    expect(await (await s.call("GET", "/sitemap-en.xml")).text()).toContain("/en/books/dune/</loc>");
    expect(await (await s.call("GET", "/sitemap-fa.xml")).text()).not.toContain("/books/");
  });

  it("finds an item in site search, linked to its page", async () => {
    const s = await shelfSite();
    await addBook(s, "dune", { title: "Dune", author: "Herbertson" });
    const html = await (await s.call("GET", "/en/search/?q=Herbertson")).text();
    expect(html).toContain('href="/en/books/dune/"');
  });

  it("draws an item page (6 queries) and a list page (7) in a handful of queries", async () => {
    const s = await shelfSite();
    for (const slug of ["a", "b", "c"]) await addBook(s, slug, { title: `Book ${slug}` });
    s.platform.queries.length = 0;
    expect((await s.call("GET", "/en/books/b/")).status).toBe(200);
    expect(s.platform.queries.length).toBeLessThanOrEqual(8);
    s.platform.queries.length = 0;
    expect((await s.call("GET", "/en/books/2/")).status).toBe(200);
    expect(s.platform.queries.length).toBeLessThanOrEqual(8);
  });
});
