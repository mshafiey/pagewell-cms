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
import {
  ITEM_LIST_MAX_OFFSET,
  type ItemRule,
  type ItemWhere,
  itemReader,
  listLiveItemSlugs,
} from "./items.public.js";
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

describe("item reader: rows read", () => {
  it("looks items up by their id, not through all items of the type", async () => {
    const t = await site();
    const made = await addBook(t, "a", { title: "A" });
    t.queries.length = 0;
    expect(await itemReader(t.deps.db).byIds(type, [made.id])).toMatchObject([{ slug: "a" }]);
    expect(t.queries[0]).toContain('+"items"."type"');
    expect(await itemReader(t.deps.db).byIds({ id: "shelf:other" }, [made.id])).toEqual([]);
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

describe("item reader: rules, orders and values (ADR 0106)", () => {
  const add = async (t: TestDeps, slug: string, data: Record<string, unknown>) =>
    addBook(t, slug, { title: slug, ...data } as Book);
  async function shelf() {
    const t = await site();
    await add(t, "a", { shelf: "sea", size: { w: 10, h: 40 }, name: { en: "beta" } });
    await add(t, "b", { shelf: "sky", size: { w: 90, h: 20 }, name: { en: "Alpha" } });
    await add(t, "c", { shelf: "sea" });
    const read = itemReader(t.deps.db);
    const slugs = async (where: ItemWhere) =>
      (await read.list(type, "en", { where })).map((i) => i.slug).sort();
    return { t, read, slugs };
  }

  it("keeps ranges, groups and any of several rules, and never an item without the field", async () => {
    const { slugs, read } = await shelf();
    expect(await slugs([{ field: "size.h", from: 20, below: 40 }])).toEqual(["b"]);
    expect(await slugs([{ field: "size.h", from: 40 }])).toEqual(["a"]);
    expect(await slugs([{ field: "size.w", below: 1000 }])).toEqual(["a", "b"]);
    const longest: ItemRule = {
      anyOf: [
        { field: "size.w", from: 30 },
        { field: "size.h", from: 30 },
      ],
    };
    expect(await slugs([longest])).toEqual(["a", "b"]);
    expect(await slugs([longest, { field: "shelf", equals: "sea" }])).toEqual(["a"]);
    expect(await slugs([{ field: "name.en", equals: "Alpha" }])).toEqual(["b"]);
    expect(await slugs([{ field: "name.en", not: "Alpha" }])).toEqual(["a", "c"]);
    expect(await slugs([{ anyOf: [] }])).toEqual([]);
    expect(await slugs([{ field: "shelf", from: 0 }])).toEqual([]);
    expect(await read.count(type, "en", [longest])).toBe(2);
  });

  it("orders by a field, without capital letters, and puts items without it last", async () => {
    const { read } = await shelf();
    const by = async (field: string, direction: "asc" | "desc") =>
      (await read.list(type, "en", { order: { field, direction } })).map((i) => i.slug);
    expect(await by("name.en", "asc")).toEqual(["b", "a", "c"]);
    expect(await by("size.h", "desc")).toEqual(["a", "b", "c"]);
  });

  it("gives the values of a field with their numbers, of published items that match", async () => {
    const { t, read } = await shelf();
    await addBook(t, "d", { title: "D", shelf: "draft" }, false);
    expect(await read.values(type, "en", "shelf")).toEqual([
      { value: "sea", count: 2 },
      { value: "sky", count: 1 },
    ]);
    expect(await read.values(type, "en", "name.en", { field: "shelf", equals: "sea" })).toEqual([
      { value: "beta", count: 1 },
    ]);
  });

  it("refuses names, ranges and numbers of rules that are not safe", async () => {
    const { read } = await shelf();
    const list = (where: ItemWhere) => read.list(type, "en", { where });
    for (const field of ["a') --", "a.b.c", 'a."b', "a."]) {
      await expect(list([{ field, from: 1 }])).rejects.toThrow(/Not a field name/);
      await expect(read.values(type, "en", field)).rejects.toThrow(/Not a field name/);
      await expect(read.list(type, "en", { order: { field, direction: "asc" } })).rejects.toThrow(
        /field name/,
      );
    }
    await expect(list([{ field: "a", from: Number.NaN }])).rejects.toThrow(/Not a range/);
    await expect(list([{ field: "a" }])).rejects.toThrow(/Not a range/);
    await expect(list(Array(31).fill({ field: "a", equals: 1 }))).rejects.toThrow(/at most 30/);
    await expect(list(Array(11).fill({ field: "a", from: 1, below: 2 }))).rejects.toThrow(/at most 30/);
  });
});

describe("item pages: what a list lets visitors choose", () => {
  const page = (find: unknown) => ({
    base: "bad",
    view: () => null,
    template: "<p></p>",
    list: { title: () => "", card: () => ({}), template: "<p></p>", find },
  });
  it("is checked at start", () => {
    const choose = () => null;
    for (const params of [[], ["Kind"], ["a", "a"], ["a=b"], Array.from({ length: 13 }, (_, i) => `p${i}`)])
      expect(() => checkItemPage("bad", page({ params, choose }) as never)).toThrow(/find.params/);
    expect(() => checkItemPage("bad", page({ params: ["a"] }) as never)).toThrow(/find.choose/);
    expect(() => checkItemPage("bad", page({ params: ["a"], choose, more: 1 }) as never)).toThrow(
      /find.more/,
    );
    expect(() => checkItemPage("ok", page({ params: ["a"], choose }) as never)).not.toThrow();
  });
});
