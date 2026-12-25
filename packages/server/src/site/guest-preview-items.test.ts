import { createPreviewLink } from "@pagewell/core";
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
import { type TestSite, testSite } from "../public/public.test-utils.js";

// Guest preview links of draft plugin items: drawn by their type's public page (ADR 0041, ADR 0042).

type Data = Record<string, unknown>;
// A hand-written schema (the server package has no zod): any object with a string `title`.
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as Data | null)?.title === "string"
      ? { success: true as const, data: v as Data }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};
/** Each language's name of a person: every language the test site uses. */
const NAMES = { en: "Ada the painter", fa: "آدا نقاش" } as const;

const types: Record<string, ContentType<Data>> = {};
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
      const perms = { fields, edit: "shelf:edit", publish: "shelf:publish" } as const;
      types.book = ctx.contentTypes.register({
        name: "book",
        label: "Books",
        ...perms,
        page: {
          base: "books",
          // Passes the owner's data on as it is: core's data rules must still keep it safe.
          view: ({ item }) => ({ title: String(item.data.title), data: item.data }),
          template: `<article class="shelf-book"><h1>{{item.title}}</h1>{{#item}}{{>pw.picture}}{{/item}}{{#item.links}}<a href="{{url}}">more</a>{{/item.links}}</article>`,
        },
      });
      types.person = ctx.contentTypes.register({
        name: "person",
        label: "People",
        ...perms,
        page: {
          base: "people",
          itemLocale: "main",
          view: ({ item, locale }) => {
            const name = (item.data.names as Record<string, string>)[locale] ?? String(item.data.title);
            return { title: name, data: { name } };
          },
          template: `<h1 class="shelf-person">{{item.name}}</h1>`,
        },
      });
      types.note = ctx.contentTypes.register({ name: "note", label: "Notes", ...perms });
    },
  }),
]);

async function shelfSite() {
  const s = await testSite(["en", "fa"], { plugins });
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { shelf: "on" } } });
  return s;
}

const draft = (s: TestSite, type: string, data: Data, locale: Locale = "en") =>
  saveItemDraft(s.deps, s.owner, types[type] as ContentType<Data>, { locale, slug: "soon", data });

const shareLink = (s: TestSite, id: string, locale = "en") =>
  s.call("POST", "/api/admin/preview-links", { cookie: s.cookie, body: { kind: "item", id, locale } });

async function pathOf(s: TestSite, id: string, locale = "en") {
  const res = await shareLink(s, id, locale);
  expect(res.status).toBe(201);
  return ((await res.json()) as { path: string }).path;
}

const guest = (s: TestSite, path: string) => s.call("GET", path, { origin: null });

async function expectPlain404(res: Response) {
  expect(res.status).toBe(404);
  expect(await res.text()).toBe("Not found");
  expect(res.headers.get("cache-control")).toBe("private, no-store");
}

describe("guest preview link of a plugin item", () => {
  it("draws the draft with its type's page template, no-index, no-store and no-referrer", async () => {
    const s = await shelfSite();
    const item = await draft(s, "book", { title: "Dune draft" });
    const res = await guest(s, await pathOf(s, item.id));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<article class="shelf-book"><h1>Dune draft</h1>');
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("content-security-policy")).toMatch(/sandbox allow-same-origin$/);
    await s.platform.background.settle();
    expect(s.platform.cache.entries.size).toBe(0);
    expect((await s.call("GET", "/en/books/soon/")).status).toBe(404);
    expect(await (await s.call("GET", "/sitemap-en.xml")).text()).not.toContain("soon");
  });

  it("shows an item of every language right to left in an RTL language and left to right in an LTR one", async () => {
    const s = await shelfSite();
    const item = await draft(s, "person", { title: "Ada", names: NAMES });
    const rtl = await (await guest(s, await pathOf(s, item.id, "fa"))).text();
    expect(rtl).toContain('<html lang="fa" dir="rtl">');
    expect(rtl).toContain(`<h1 class="shelf-person">${NAMES.fa}</h1>`);
    const ltr = await (await guest(s, await pathOf(s, item.id, "en"))).text();
    expect(ltr).toContain('<html lang="en" dir="ltr">');
    expect(ltr).toContain(`<h1 class="shelf-person">${NAMES.en}</h1>`);
  });

  it("keeps the data rules: a forged photo or unsafe link from the data is never drawn", async () => {
    const s = await shelfSite();
    const item = await draft(s, "book", {
      title: "Forged",
      photo: { url: "https://tracker.example/forged.png" },
      cover: { url: "https://tracker.example/cover.png" },
      src: "https://tracker.example/p.gif",
      links: [{ url: "javascript:alert(1)" }],
    });
    const html = await (await guest(s, await pathOf(s, item.id))).text();
    expect(html).toContain("<h1>Forged</h1>");
    expect(html).not.toContain("tracker.example");
    expect(html).not.toContain("javascript:");
  });

  it("refuses a content type without a public page", async () => {
    const s = await shelfSite();
    const item = await draft(s, "note", { title: "Private note" });
    const res = await shareLink(s, item.id);
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("no public page");
  });

  it("is a plain 404 while the plugin is off", async () => {
    const s = await shelfSite();
    const item = await draft(s, "book", { title: "Dune draft" });
    const path = await pathOf(s, item.id);
    await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { shelf: "off" } } });
    await expectPlain404(await guest(s, path));
  });

  it("is a plain 404 once the item is published, and the link stays gone after unpublish", async () => {
    const s = await shelfSite();
    const book = types.book as ContentType<Data>;
    const item = await draft(s, "book", { title: "Dune draft" });
    const path = await pathOf(s, item.id);
    await publishItem(s.deps, s.owner, book, item.id);
    await expectPlain404(await guest(s, path));
    const list = await s.call("GET", `/api/admin/preview-links?kind=item&id=${item.id}`, {
      cookie: s.cookie,
    });
    expect(await list.json()).toEqual([]);
    await unpublishItem(s.deps, s.owner, book, item.id);
    await expectPlain404(await guest(s, path));
  });

  it("gives the AI no way to share an item", async () => {
    const s = await shelfSite();
    const item = await draft(s, "book", { title: "Dune draft" });
    const ai = { type: "ai" as const, userId: s.owner.userId, role: "owner" as const, clientId: "app" };
    await expect(
      createPreviewLink(s.deps, ai, { kind: "item", id: item.id, locale: "en" }, plugins),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("draws an item preview in at most 8 queries", async () => {
    const s = await shelfSite();
    const item = await draft(s, "book", { title: "Dune draft" });
    const path = await pathOf(s, item.id);
    s.platform.queries.length = 0;
    expect((await guest(s, path)).status).toBe(200);
    expect(s.platform.queries.length).toBeLessThanOrEqual(8);
  });
});
