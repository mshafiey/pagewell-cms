import {
  LIST_ENTRIES_MAX,
  LIST_NAME_MAX,
  LIST_TYPES,
  LISTS_MAX,
  type List,
  listMainField,
  type PagePart,
} from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lists, pages, pageTranslations, siteDraft } from "../../db/schema/index.js";
import { applySiteDraft, goBackToBefore } from "./apply.service.js";
import { getSiteLists } from "./lists.service.js";
import { getSiteDraft, redoSiteChange, throwAwaySiteChanges, undoSiteChange } from "./site-draft.service.js";
import { ai, as, blockId, createSiteEnv, owner, type SiteEnv } from "./site-draft.test-utils.js";

let env: SiteEnv;
beforeEach(async () => {
  env = await createSiteEnv();
}, 30_000);
afterEach(() => env?.dispose());

const id = (n: number) => `01JC0000000000000000000E${String(n).padStart(2, "0")}`;
const MENU = id(90);
const KEY = `list:${MENU}`;
const entry = (n: number, name: string, more = {}) => ({
  op: "add_list_entry" as const,
  list: MENU,
  id: id(n),
  texts: { en: { name } },
  ...more,
});
/** "Our menu" with three entries, in the preview. */
const addMenu = () =>
  env.change([
    {
      op: "add_list",
      id: MENU,
      type: "prices",
      texts: { en: { name: "Our menu" }, fa: { name: "منوی ما" } },
    },
    entry(1, "Espresso", { texts: { en: { name: "Espresso", price: "2.40 €", group: "Drinks" } } }),
    entry(2, "Cake"),
    entry(3, "Tea", { after: id(1) }),
  ]);
const names = (list: List) =>
  list.entries.map((e) => (e.texts[0] as { name?: string } | undefined)?.name ?? null);
const menu = () => env.read<List>(KEY);
const liveLists = () => env.deps.db.select().from(lists);

describe("lists in the site preview", () => {
  it("a list: add, change words of one language, turn off and on, delete", async () => {
    await addMenu();
    expect(names(await menu())).toEqual(["Espresso", "Tea", "Cake"]);
    const part = (await getSiteDraft(env.deps, owner)).parts.find((p) => p.key === KEY);
    expect(part?.names).toEqual([
      { locale: "en", name: "Our menu" },
      { locale: "fa", name: "منوی ما" },
    ]);
    await env.change([
      { op: "set_list", list: MENU, texts: { en: { text: "Fresh" }, fa: { name: "" } } },
      { op: "hide_list", list: MENU, hidden: true },
    ]);
    expect(await menu()).toMatchObject({
      off: true,
      texts: [{ locale: "en", name: "Our menu", text: "Fresh" }],
    });
    await env.change([{ op: "hide_list", list: MENU, hidden: false }]);
    expect(await menu()).not.toHaveProperty("off");
    await env.change([{ op: "remove_list", list: MENU }]);
    expect(await getSiteLists(env.deps, owner)).toEqual([]);
  });

  it("an entry: change, hide, copy, move and delete", async () => {
    await addMenu();
    const target = { kind: "page" as const, id: env.about.id };
    await env.change([
      {
        op: "set_list_entry",
        list: MENU,
        entry: id(1),
        texts: { en: { price: "2.60 €", group: "" }, fa: { name: "اسپرسو" } },
        target,
        stars: 5,
      },
      { op: "hide_list_entry", list: MENU, entry: id(2), hidden: true },
      { op: "copy_list_entry", list: MENU, entry: id(1), id: id(4) },
      { op: "move_list_entry", list: MENU, entry: id(3), after: null },
    ]);
    const { entries } = await menu();
    expect(entries.map((e) => e.id)).toEqual([id(3), id(1), id(4), id(2)]);
    expect(entries[1]).toEqual({
      id: id(1),
      target,
      stars: 5,
      texts: [
        { locale: "en", name: "Espresso", price: "2.60 €" },
        { locale: "fa", name: "اسپرسو" },
      ],
    });
    expect(entries[2]).toEqual({ ...entries[1], id: id(4) });
    expect(entries[3]).toMatchObject({ hidden: true });
    await env.change([
      { op: "set_list_entry", list: MENU, entry: id(1), target: null },
      { op: "hide_list_entry", list: MENU, entry: id(2), hidden: false },
      { op: "remove_list_entry", list: MENU, entry: id(3) },
    ]);
    const after = await menu();
    expect(after.entries.map((e) => e.id)).toEqual([id(1), id(4), id(2)]);
    expect(after.entries[0]).not.toHaveProperty("target");
    expect(after.entries[2]).not.toHaveProperty("hidden");
  });

  it("copy: a list with a name of its own; changing it leaves the first one alone", async () => {
    await addMenu();
    await env.change([
      { op: "copy_list", list: MENU, id: id(91) },
      { op: "remove_list_entry", list: id(91), entry: id(1) },
    ]);
    const copy = await env.read<List>(`list:${id(91)}`);
    expect(copy.texts.map((t) => t.name)).toEqual(["Our menu 2", "منوی ما 2"]);
    expect([names(copy).length, names(await menu()).length]).toEqual([2, 3]);
    const long = { en: { name: `${"a".repeat(LIST_NAME_MAX - 3)}😀` } };
    await env.change([
      { op: "set_list", list: MENU, texts: long },
      { op: "copy_list", list: MENU, id: id(92) },
    ]);
    expect((await env.read<List>(`list:${id(92)}`)).texts[0]?.name).toBe(
      `${"a".repeat(LIST_NAME_MAX - 3)} 2`,
    );
    await expect(env.change([{ op: "copy_list", list: id(99) }])).rejects.toMatchObject({
      fields: { "changes.0": ["There is no such list"] },
    });
  });

  it("every type works with its main field, and refuses entries and lists without a name", async () => {
    for (const [n, type] of LIST_TYPES.entries()) {
      const list = id(50 + n);
      const add = { op: "add_list" as const, id: list, type, texts: { en: { name: type } } };
      const texts = { en: { [listMainField(type)]: "Word" } };
      await env.change([add, { op: "add_list_entry", list, texts }]);
      await expect(
        env.change([{ op: "add_list_entry", list, texts: { en: { group: "Only a group" } } }]),
        type,
      ).rejects.toMatchObject({ code: "validation" });
    }
    expect((await getSiteLists(env.deps, owner)).map((l) => l.type)).toEqual(LIST_TYPES);
    await expect(env.change([{ op: "add_list", type: "steps", texts: {} }])).rejects.toMatchObject({
      code: "validation",
    });
  }, 60_000); // one change per list type: slow when every package tests at once

  it("refuses unknown fields, links to nothing, an AI's unknown photo and missing entries", async () => {
    await addMenu();
    const bad = [
      [entry(5, "X", { texts: { en: { name: "X", html: "<b>" } } }), owner],
      [entry(5, "X", { target: { kind: "page", id: id(98) } }), owner],
      [entry(5, "X", { mediaId: id(98) }), ai],
      [{ op: "move_list_entry", list: MENU, entry: id(1), after: id(98) }, owner],
      [{ op: "remove_list_entry", list: MENU, entry: id(98) }, owner],
      [entry(1, "Same id"), owner],
    ] as const;
    for (const [change, actor] of bad) {
      await expect(env.change([change], actor), JSON.stringify(change)).rejects.toMatchObject({
        code: "validation",
      });
    }
    await expect(env.change([entry(5, "X")], as("author"))).rejects.toMatchObject({ code: "forbidden" });
    await env.change([entry(5, "By the AI")], ai);
  });

  it("holds at most 100 entries in a list and 20 lists", async () => {
    await addMenu();
    const data = await menu();
    const first = data.entries[0] as List["entries"][number];
    const ulid = (n: number) => `01JC000000000000000000${String(n).padStart(4, "0")}`;
    const full = {
      ...data,
      entries: Array.from({ length: LIST_ENTRIES_MAX }, (_, n) => ({ ...first, id: ulid(n) })),
    };
    await throwAwaySiteChanges(env.deps, owner);
    const at = env.deps.clock.now();
    await env.deps.db.insert(lists).values({ id: MENU, data: full as List, updatedAt: at });
    await expect(env.change([entry(5, "One more")])).rejects.toMatchObject({ code: "validation" });
    await expect(env.change([{ op: "copy_list_entry", list: MENU, entry: ulid(0) }])).rejects.toMatchObject({
      code: "validation",
    });

    const more = Array.from({ length: LISTS_MAX - 1 }, (_, n) => ({
      id: id(n),
      data: data as List,
      updatedAt: at,
    }));
    for (const row of more) await env.deps.db.insert(lists).values(row);
    const add = { op: "add_list" as const, type: "steps" as const, texts: { en: { name: "Steps" } } };
    await expect(env.change([add])).rejects.toMatchObject({ code: "conflict" });
    await env.change([{ op: "remove_list", list: id(0) }, add]);
    expect(await getSiteLists(env.deps, owner)).toHaveLength(LISTS_MAX);
  });

  it("says where a list is used, on live and on changed pages", async () => {
    await addMenu();
    const usedOn = async () => (await getSiteLists(env.deps, owner))[0]?.usedOn;
    expect(await usedOn()).toEqual([]);
    // The sections that show a list come in 31.7; until then only stored content can name one.
    const block = { id: blockId(70), type: "price-list", data: { listId: MENU } };
    await env.deps.db
      .update(pageTranslations)
      .set({ blocks: [block] as never })
      .where(eq(pageTranslations.pageId, env.home.id));
    expect(await usedOn()).toEqual([{ page: env.home.id, title: "fa home" }]);
    // A draft shows it too: deleting the list would empty that page.
    const draft = async (status: "draft" | "published") =>
      env.deps.db.update(pages).set({ status }).where(eq(pages.id, env.home.id));
    await draft("draft");
    expect(await usedOn()).toEqual([{ page: env.home.id, title: "fa home", draft: true }]);
    await draft("published");
    // The page in the preview counts, not the live one.
    const [en, fa] = (await env.read<PagePart>(`page:${env.about.id}`)).translations;
    const data = JSON.stringify({ translations: [{ ...en, title: "Prices", blocks: [block] }, fa] });
    await env.deps.db.insert(siteDraft).values([
      { key: `page:${env.about.id}`, data, search: null, liveAt: "", rev: "r" },
      { key: `page:${env.home.id}`, data: null, search: null, liveAt: "", rev: "r" },
    ]);
    expect(await usedOn()).toEqual([{ page: env.about.id, title: "Prices" }]);
  });
});

describe("lists go live", () => {
  it("undo, redo, Apply, changed meanwhile and go back", async () => {
    const { step } = await addMenu();
    await undoSiteChange(env.deps, owner, step);
    expect(await getSiteLists(env.deps, owner)).toEqual([]);
    await redoSiteChange(env.deps, owner, step);
    expect(await liveLists()).toEqual([]);
    const data = await menu();
    await applySiteDraft(env.deps, owner, step);
    expect(await liveLists()).toMatchObject([{ id: MENU, data }]);

    const changed = await env.change([{ op: "set_list", list: MENU, texts: { en: { name: "Cards" } } }]);
    await env.deps.db.update(lists).set({ updatedAt: "2030-01-01T00:00:00.000Z" });
    await expect(applySiteDraft(env.deps, owner, changed.step)).rejects.toMatchObject({
      fields: { [KEY]: [expect.any(String)] },
    });
    await throwAwaySiteChanges(env.deps, owner);

    const removed = await env.change([{ op: "remove_list", list: MENU }]);
    const { applied } = await applySiteDraft(env.deps, owner, removed.step);
    expect(await liveLists()).toEqual([]);
    const back = await goBackToBefore(env.deps, owner, applied);
    expect(await menu()).toEqual(data);
    await applySiteDraft(env.deps, owner, back.step);
    expect(await liveLists()).toMatchObject([{ id: MENU, data }]);
  });
});
