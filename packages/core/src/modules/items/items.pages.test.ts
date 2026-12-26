import type { Locale, Settings } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { ContentType, ItemViewCall } from "../../plugins/contract.js";
import { definePlugin } from "../../plugins/contract.js";
import { checkItemPage, findItemPage } from "../../plugins/item-pages.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { as, contentTestDeps } from "../content.test-utils.js";
import { searchContent } from "../search/search.service.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { updateSettings } from "../settings/settings.service.js";
import {
  findLiveItemList,
  findLiveItemPage,
  ITEM_LIST_MAX_PAGE,
  ITEM_VIEW_READS,
  itemListPageCount,
} from "./items.pages.js";
import { ITEM_LIST_MAX_OFFSET, itemReader, listLiveItemSlugs } from "./items.public.js";
import { publishItem, saveItemDraft, unpublishItem } from "./items.service.js";

// The reads of plugin item pages and their search rows (ADR 0042).

type Book = { title: string; shelf?: string };
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as Partial<Book>)?.title === "string"
      ? { success: true as const, data: v as Book }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};

const hideParser = {
  safeParse: (v: unknown) => {
    const hideShelf = (v as { hideShelf?: unknown } | null)?.hideShelf;
    return { success: true as const, data: { hideShelf: typeof hideShelf === "string" ? hideShelf : "" } };
  },
};

let book: ContentType<Book> | undefined;
let reads = 0;
const registry = createPluginRegistry([
  definePlugin({
    id: "shelf",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Shelf", what: "Books.", adds: "a book list.", icon: "grid" },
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
          async view({ item, read }: ItemViewCall<Book>) {
            for (let i = 0; i < reads; i++) await read.count({ id: "shelf:book" }, "en");
            return { title: item.data.title, data: { title: item.data.title } };
          },
          template: "<h1>{{item.title}}</h1>",
          list: {
            title: () => "Books",
            card: (i, _locale, { settings }) => ({
              title: i.data.title,
              hidden: settings(hideParser).hideShelf,
            }),
            template: "<ul></ul>",
            perPage: 2,
          },
          // A setting may take one shelf off the site: its books lose their pages, list rows and sitemap lines.
          filter: ({ settings }) => {
            const { hideShelf } = settings(hideParser);
            return hideShelf ? { field: "shelf", not: hideShelf } : null;
          },
          search: (data) => ({ title: data.title, text: `A book on ${data.shelf ?? "nothing"}` }),
        },
      });
    },
  }),
]);
const type = book as ContentType<Book>;
const entry = findItemPage(registry, "books");
if (!entry) throw new Error("no page");

async function addBook(t: TestDeps, slug: string, data: Book, publish = true, locale: Locale = "en") {
  const made = await saveItemDraft(t.deps, as("editor"), type, { locale, slug, data });
  if (publish) await publishItem(t.deps, as("editor"), type, made.id);
  return made;
}

async function site(on = true) {
  const t = await contentTestDeps();
  if (on) await updateSettings(t.deps, as("owner"), { plugins: { shelf: "on" } });
  return t;
}

describe("item reader for pages", () => {
  it("lists published items only, from an offset, filtered by a field, and counts them", async () => {
    const t = await site();
    await addBook(t, "a", { title: "A", shelf: "sea" });
    await addBook(t, "b", { title: "B", shelf: "sky" });
    await addBook(t, "c", { title: "C", shelf: "sea" });
    await addBook(t, "d", { title: "D", shelf: "sea" }, false);
    const read = itemReader(t.deps.db);
    expect(await read.count(type, "en")).toBe(3);
    const pages = [
      ...(await read.list(type, "en", { limit: 2 })),
      ...(await read.list(type, "en", { offset: 2 })),
    ];
    expect(pages.map((i) => i.slug).sort()).toEqual(["a", "b", "c"]);
    const sea = await read.list(type, "en", { where: { field: "shelf", equals: "sea" } });
    expect(sea.map((i) => i.slug).sort()).toEqual(["a", "c"]);
    expect(await read.count(type, "en", { field: "shelf", equals: "sea" })).toBe(2);
  });

  it("reads items by id, never a draft, and refuses a field name that is not plain", async () => {
    const t = await site();
    const live = await addBook(t, "a", { title: "A" });
    const draft = await addBook(t, "b", { title: "B" }, false);
    const read = itemReader(t.deps.db);
    expect((await read.byIds(type, [live.id, draft.id])).map((i) => i.slug)).toEqual(["a"]);
    await expect(read.list(type, "en", { where: { field: "a') OR 1=1 --", equals: 1 } })).rejects.toThrow(
      /Not a field name/,
    );
  });
});

describe("item pages: reads", () => {
  it("finds a published item while the plugin is on; a draft, an off plugin or another language is null", async () => {
    const t = await site();
    await addBook(t, "live", { title: "Live" });
    await addBook(t, "draft", { title: "Draft" }, false);
    const { settings } = await loadStoredSettings(t.deps);
    expect((await findLiveItemPage(t.deps, settings, entry, "en", "live"))?.view.title).toBe("Live");
    expect(await findLiveItemPage(t.deps, settings, entry, "en", "draft")).toBeNull();
    expect(await findLiveItemPage(t.deps, settings, entry, "fa", "live")).toBeNull();
    const off = { ...settings, plugins: {} };
    expect(await findLiveItemPage(t.deps, off, entry, "en", "live")).toBeNull();
  });

  it(`lets a view read at most ${ITEM_VIEW_READS} times`, async () => {
    const t = await site();
    await addBook(t, "live", { title: "Live" });
    const { settings } = await loadStoredSettings(t.deps);
    reads = ITEM_VIEW_READS;
    t.queries.length = 0;
    await findLiveItemPage(t.deps, settings, entry, "en", "live");
    expect(t.queries).toHaveLength(1 + ITEM_VIEW_READS);
    reads = ITEM_VIEW_READS + 1;
    await expect(findLiveItemPage(t.deps, settings, entry, "en", "live")).rejects.toThrow(/at most/);
    reads = 0;
  });

  it("pages a list and ends after the last page", async () => {
    const t = await site();
    for (const slug of ["a", "b", "c"]) await addBook(t, slug, { title: slug });
    const { settings } = await loadStoredSettings(t.deps);
    const first = await findLiveItemList(t.deps, settings, entry, "en", 1);
    expect(first).toMatchObject({ title: "Books", total: 3, perPage: 2 });
    expect(first?.cards).toHaveLength(2);
    expect((await findLiveItemList(t.deps, settings, entry, "en", 2))?.cards).toHaveLength(1);
    expect(await findLiveItemList(t.deps, settings, entry, "en", 3)).toBeNull();
  });
});

describe("item pages: a filter from the plugin's settings", () => {
  const hiding = (settings: Settings, shelf: string): Settings => ({
    ...settings,
    pluginSettings: { ...settings.pluginSettings, shelf: { hideShelf: shelf } },
  });

  it("keeps items whose field differs or is missing, with `not` in the reader", async () => {
    const t = await site();
    await addBook(t, "a", { title: "A", shelf: "sea" });
    await addBook(t, "b", { title: "B", shelf: "sky" });
    await addBook(t, "c", { title: "C" });
    const read = itemReader(t.deps.db);
    const notSea = await read.list(type, "en", { where: { field: "shelf", not: "sea" } });
    expect(notSea.map((i) => i.slug).sort()).toEqual(["b", "c"]);
    expect(await read.item(type, "en", "a", { field: "shelf", not: "sea" })).toBeNull();
    expect(await listLiveItemSlugs(t.deps.db, type, "en", 10, { field: "shelf", not: "sea" })).toHaveLength(
      2,
    );
  });

  it("gives each card of a list the plugin's current settings", async () => {
    const t = await site();
    await addBook(t, "a", { title: "A", shelf: "sky" });
    const { settings } = await loadStoredSettings(t.deps);
    const cards = async (now: Settings) => (await findLiveItemList(t.deps, now, entry, "en", 1))?.cards;
    expect(await cards(settings)).toEqual([{ slug: "a", data: { title: "A", hidden: "" } }]);
    expect(await cards(hiding(settings, "sea"))).toEqual([
      { slug: "a", data: { title: "A", hidden: "sea" } },
    ]);
  });

  it("hides the matching items from the list, its count and pager, and their own pages", async () => {
    const t = await site();
    for (const slug of ["a", "b", "c"]) await addBook(t, slug, { title: slug, shelf: "sea" });
    await addBook(t, "d", { title: "d", shelf: "sky" });
    const { settings } = await loadStoredSettings(t.deps);
    expect(await findLiveItemList(t.deps, settings, entry, "en", 1)).toMatchObject({ total: 4, pages: 2 });
    const hidden = hiding(settings, "sea");
    t.queries.length = 0;
    const list = await findLiveItemList(t.deps, hidden, entry, "en", 1);
    expect(t.queries).toHaveLength(2);
    expect(list).toMatchObject({ total: 1, pages: 1, cards: [{ slug: "d" }] });
    expect(await findLiveItemList(t.deps, hidden, entry, "en", 2)).toBeNull();
    expect(await findLiveItemPage(t.deps, hidden, entry, "en", "a")).toBeNull();
    expect((await findLiveItemPage(t.deps, hidden, entry, "en", "d"))?.view.title).toBe("d");
  });

  it("refuses a page whose filter is not a function at start", () => {
    const page = { base: "bad", view: () => null, template: "<p></p>", filter: "shelf" };
    expect(() => checkItemPage("bad", page as never)).toThrow(/filter is not a function/);
  });
});

describe("item pages: the page bound", () => {
  it("counts pages within the reader's offset bound and the highest page an address takes", () => {
    expect(itemListPageCount(5, 2)).toBe(3);
    expect(itemListPageCount(100_000, 12)).toBe(Math.floor(ITEM_LIST_MAX_OFFSET / 12) + 1);
    expect(itemListPageCount(100_000, 1)).toBe(ITEM_LIST_MAX_PAGE);
  });

  it("refuses an offset past the bound instead of repeating the last window", async () => {
    const t = await site();
    const read = itemReader(t.deps.db);
    await expect(read.list(type, "en", { offset: ITEM_LIST_MAX_OFFSET + 1 })).rejects.toThrow(/offset/);
    expect(await read.list(type, "en", { offset: ITEM_LIST_MAX_OFFSET })).toEqual([]);
  });

  it("is null for a page past the bound, with no query", async () => {
    const t = await site();
    const { settings } = await loadStoredSettings(t.deps);
    t.queries.length = 0;
    expect(await findLiveItemList(t.deps, settings, entry, "en", itemListPageCount(1e9, 2) + 1)).toBeNull();
    expect(t.queries).toHaveLength(0);
  });
});

describe("item pages: search", () => {
  it("finds a published item only when the caller names its type, and not after it is unpublished", async () => {
    const t = await site();
    const made = await addBook(t, "deep", { title: "Deep water", shelf: "oceans" });
    const asked = { q: "oceans", locale: "en" as const };
    expect((await searchContent(t.deps, asked)).items).toEqual([]);
    const found = await searchContent(t.deps, { ...asked, itemTypes: [type.id] });
    expect(found.items).toMatchObject([{ type: "item", itemType: "shelf:book", slug: "deep" }]);
    await unpublishItem(t.deps, as("editor"), type, made.id);
    expect((await searchContent(t.deps, { ...asked, itemTypes: [type.id] })).items).toEqual([]);
  });

  it("never indexes a draft", async () => {
    const t = await site();
    await addBook(t, "draft", { title: "Hidden", shelf: "secrets" }, false);
    expect((await searchContent(t.deps, { q: "secrets", itemTypes: [type.id] })).items).toEqual([]);
  });
});
