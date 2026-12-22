import type { LookPart, Menu, PagePart } from "@pagewell/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { siteDraft } from "../../db/schema/index.js";
import { auditRows } from "../content.test-utils.js";
import { readSiteVersion } from "../live/site-version.js";
import { updatePage } from "../pages/pages.service.js";
import type { TextsPart } from "./parts.js";
import {
  changeSite,
  getSiteDraft,
  getSitePart,
  redoSiteChange,
  throwAwaySiteChanges,
  undoSiteChange,
} from "./site-draft.service.js";
import { ai, as, blockId, createSiteEnv, owner, type SiteEnv } from "./site-draft.test-utils.js";

let env: SiteEnv;
let about: string;
beforeEach(async () => {
  env = await createSiteEnv();
  about = `page:${env.about.id}`;
}, 30_000);
afterEach(() => env?.dispose());

const blocks = (page: PagePart, n = 0) => page.translations[n]?.blocks ?? [];

describe("changes in the site preview", () => {
  it("look: only the sent fields change; hours can be set and emptied", async () => {
    const before = await env.read<LookPart>("look");
    const hours = [{ day: 1, open: "09:00", close: "17:00" }];
    await env.change([{ op: "set_look", look: { accent: "#112233" }, hours }]);
    expect(await env.read("look")).toEqual({ ...before, look: { ...before.look, accent: "#112233" }, hours });
    await env.change([{ op: "set_look", hours: null }]);
    expect(await env.read<LookPart>("look")).not.toHaveProperty("hours");
  });

  it("texts: one language, the others stay", async () => {
    await env.change([{ op: "set_texts", locale: "fa", texts: { slogan: "خوش آمدید", name: "نمونهی نو" } }]);
    const texts = await env.read<TextsPart>("texts");
    expect(texts.siteName).toEqual([
      { locale: "en", name: "Example" },
      { locale: "fa", name: "نمونهی نو" },
    ]);
    expect(texts.siteTexts).toEqual([{ locale: "fa", slogan: "خوش آمدید" }]);
  });

  it("menu: add, change, move (below another link too) and remove", async () => {
    const menu = { menu: "main", locale: "en" as const };
    const item = { label: "Blog", target: { kind: "url" as const, href: "/en/blog" }, children: [] };
    await env.change([
      { op: "add_menu_item", ...menu, item },
      { op: "set_menu_item", ...menu, at: [2], item: { label: "Updates" } },
      { op: "move_menu_item", ...menu, at: [2], to: [1, 0] },
      { op: "remove_menu_item", ...menu, at: [0] },
    ]);
    const { items } = await env.read<Menu>("menu:main:en");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ label: "About", children: [{ label: "Updates", target: item.target }] });
    await expect(env.change([{ op: "move_menu_item", ...menu, at: [0], to: [0, 0] }])).rejects.toMatchObject({
      code: "validation",
    });
    await expect(env.change([{ op: "remove_menu_item", ...menu, at: [7] }])).rejects.toMatchObject({
      fields: { "changes.0": ["There is no menu link at this place"] },
    });
  });

  it("whole menu and whole page at once (31.16, the AI's proposals)", async () => {
    const items = [{ label: "Shop", target: { kind: "url" as const, href: "/en/shop" }, children: [] }];
    await env.change([{ op: "set_menu", menu: "main", locale: "en", items }]);
    expect((await env.read<Menu>("menu:main:en")).items).toEqual(items);
    const translations = [{ locale: "en" as const, title: "About us", slug: "about", blocks: [] }];
    await env.change([{ op: "replace_page", page: env.about.id, translations }]);
    expect((await env.read<PagePart>(about)).translations).toEqual([
      expect.objectContaining(translations[0]),
    ]);
    const steps = (await getSiteDraft(env.deps, owner)).steps.map((x) => x.label);
    expect(steps.slice(0, 2)).toEqual(["Page changed", "Menu changed"]);
  });

  it("page: add with a menu link to it in one call, change, remove; the front page stays", async () => {
    const id = "01JC0000000000000000000P01";
    const translations = [{ locale: "en" as const, title: "Team", slug: "team", blocks: [] }];
    await env.change([
      { op: "add_page", id, translations },
      {
        op: "add_menu_item",
        menu: "main",
        locale: "en",
        item: { label: "Team", target: { kind: "page", id }, children: [] },
      },
      { op: "set_page", page: id, locale: "en", fields: { title: "Our team" } },
    ]);
    const { parts } = await getSiteDraft(env.deps, owner);
    expect(parts.find((p) => p.key === `page:${id}`)).toMatchObject({
      state: "new",
      liveChanged: false,
      names: [{ locale: "en", name: "Our team" }],
    });
    expect((await env.read<PagePart>(`page:${id}`)).translations[0]?.title).toBe("Our team");
    await env.change([{ op: "remove_page", page: env.about.id }]);
    // A removed page has no data in the preview, so "What changed" names it by its live title.
    const removed = (await getSiteDraft(env.deps, owner)).parts.find((p) => p.key === about);
    expect(removed).toMatchObject({ state: "removed" });
    expect(removed?.names.map((n) => n.name).sort()).toEqual(["about", "fa about"]);
    await env.change([{ op: "set_page", page: env.home.id, locale: "en", fields: { title: "Start" } }]);
    expect(await env.read(about)).toBeNull();
    // Never live, so it only leaves the preview.
    await env.change([{ op: "remove_page", page: id }]);
    await expect(getSitePart(env.deps, owner, `page:${id}`)).rejects.toMatchObject({ code: "not_found" });
    await expect(env.change([{ op: "remove_page", page: env.home.id }])).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("page: an address that another page uses is refused, live or in the preview", async () => {
    const set = (page: string, slug: string) =>
      env.change([{ op: "set_page", page, locale: "en", fields: { slug } }]);
    await expect(set(env.about.id, "home")).rejects.toMatchObject({ code: "conflict" });
    await set(env.about.id, "about-us");
    await expect(set(env.home.id, "about-us")).rejects.toMatchObject({ code: "conflict" });
  });

  it("section: place and hidden reach every language, words one", async () => {
    const section = { page: env.about.id, section: blockId(20) };
    await env.change([
      { op: "move_section", ...section, after: blockId(21) },
      { op: "set_section", ...section, path: "hidden", value: true },
      { op: "set_section", ...section, locale: "fa", path: "data.heading", value: "درود" },
    ]);
    const page = await env.read<PagePart>(about);
    for (const n of [0, 1]) {
      expect(blocks(page, n).map((b) => b.type)).toEqual(["cta", "hero"]);
      expect(blocks(page, n)[1]?.hidden).toBe(true);
    }
    expect(blocks(page, 0)[1]?.data.heading).toBe("Hello about");
    expect(blocks(page, 1)[1]?.data.heading).toBe("درود");
  });

  it("section: a new page with other section ids per language has them paired", async () => {
    const id = blockId(80);
    const page = (locale: "en" | "fa", n: number) => ({
      locale,
      title: "Team",
      slug: "team",
      blocks: [{ id: blockId(n), type: "hero", data: { heading: locale } }],
    });
    await env.change([{ op: "add_page", id, translations: [page("en", 81), page("fa", 82)] }]);
    const { data, rev } = await getSitePart(env.deps, owner, `page:${id}`);
    const section = blocks(data as PagePart, 1)[0]?.id ?? "";
    expect(section).toBe(blockId(81));
    const hide = { op: "set_section" as const, page: id, section, path: "hidden", value: true };
    await changeSite(env.deps, owner, { changes: [hide], seen: { [`page:${id}`]: rev } });
    const hidden = await env.read<PagePart>(`page:${id}`);
    expect([0, 1].map((n) => blocks(hidden, n)[0]?.hidden)).toEqual([true, true]);
  });

  it("section: add needs every language; remove takes it out of all; a bad field changes nothing", async () => {
    const add = (data: Record<string, Record<string, unknown>>) =>
      env.change([
        { op: "add_section", page: env.about.id, id: blockId(90), type: "hero", data, after: null },
      ]);
    await expect(add({ en: { heading: "Hi" } })).rejects.toMatchObject({ code: "validation" });
    await add({ en: { heading: "Hi" }, fa: { heading: "سلام" } });
    expect(blocks(await env.read<PagePart>(about), 1)[0]?.id).toBe(blockId(90));
    await env.change([{ op: "remove_section", page: env.about.id, section: blockId(90) }]);
    expect(blocks(await env.read<PagePart>(about))).toHaveLength(2);
    const section = { page: env.about.id, section: blockId(20) };
    await expect(
      env.change([
        { op: "move_section", ...section },
        { op: "set_section", ...section, path: "data.heading", value: "" },
      ]),
    ).rejects.toMatchObject({ code: "validation" });
    // The AI hears about a wrong field name; it is not dropped in silence.
    await expect(
      env.change([{ op: "set_section", ...section, path: "data.hedding", value: "Hi" }], ai),
    ).rejects.toMatchObject({ code: "validation" });
    expect(blocks(await env.read<PagePart>(about))[0]?.id).toBe(blockId(20));
  });

  it("changes nothing on the live site", async () => {
    const version = await readSiteVersion(env.deps);
    await env.change([{ op: "set_page", page: env.about.id, locale: "en", fields: { title: "New" } }]);
    expect(await readSiteVersion(env.deps)).toBe(version);
  });
});

describe("limits and audit", () => {
  it("refuses a part that is too large and a full preview; the audit names the parts", async () => {
    const card = { title: "x".repeat(100), body: "y".repeat(280) };
    const section = (n: number) => {
      const data = { cards: Array.from({ length: 12 }, () => card) };
      const id = blockId(n);
      return {
        op: "add_section" as const,
        page: env.about.id,
        id,
        type: "cards",
        data: { en: data, fa: data },
      };
    };
    await expect(env.change(Array.from({ length: 30 }, (_, n) => section(30 + n)))).rejects.toMatchObject({
      code: "validation",
      message: "This part is too large",
    });
    await env.change([{ op: "remove_page", page: env.about.id }]);
    const rows = await auditRows(env, "site_draft.change");
    expect(rows.at(-1)?.meta).toMatchObject({ label: "Page removed", keys: [about] });
    await env.deps.db
      .insert(siteDraft)
      .values(Array.from({ length: 15 }, (_, n) => ({ key: `page:${n}`, data: null, liveAt: "", rev: "r" })));
    for (let n = 1; n < 13; n++) {
      await env.deps.db
        .insert(siteDraft)
        .values(
          Array.from({ length: 16 }, (_, i) => ({ key: `page:${n}-${i}`, data: null, liveAt: "", rev: "r" })),
        );
    }
    await expect(env.change([{ op: "set_look", look: { accent: "#112233" } }])).rejects.toMatchObject({
      message: "The site preview is full. Apply or throw away some changes first",
    });
  });
});

describe("undo, redo, throw away", () => {
  const title = async () => (await env.read<PagePart>(about)).translations[0]?.title;
  const rename = (t: string) =>
    env.change([{ op: "set_page", page: env.about.id, locale: "en", fields: { title: t } }]);

  it("undoes and redoes step by step; a new change ends the redo", async () => {
    const one = await rename("One");
    const two = await rename("Two");
    await expect(undoSiteChange(env.deps, owner, one.step)).rejects.toMatchObject({ code: "conflict" });
    await undoSiteChange(env.deps, owner, two.step);
    expect(await title()).toBe("One");
    await undoSiteChange(env.deps, owner, one.step);
    expect(await title()).toBe("about");
    expect((await getSiteDraft(env.deps, owner)).parts).toEqual([]);
    await redoSiteChange(env.deps, owner, one.step);
    expect(await title()).toBe("One");
    await rename("Three");
    await expect(redoSiteChange(env.deps, owner, two.step)).rejects.toMatchObject({ code: "conflict" });
    const { steps } = await getSiteDraft(env.deps, owner);
    expect(steps.map((s) => s.label)).toEqual([
      "Page name or address changed",
      "Page name or address changed",
    ]);
  });

  it("throws away one part or everything, and undo brings it back", async () => {
    await rename("One");
    await env.change([{ op: "set_look", look: { accent: "#112233" } }]);
    await throwAwaySiteChanges(env.deps, owner, "look");
    expect((await getSiteDraft(env.deps, owner)).parts.map((p) => p.key)).toEqual([about]);
    await throwAwaySiteChanges(env.deps, owner);
    const view = await getSiteDraft(env.deps, owner);
    expect(view.parts).toEqual([]);
    await undoSiteChange(env.deps, owner, view.steps[0]?.id ?? "");
    expect(await title()).toBe("One");
  });
});

describe("who and when", () => {
  const rename = { op: "set_page" as const, locale: "en" as const, fields: { title: "AI" } };

  it("refuses a part that changed since the caller looked, and a caller who did not look", async () => {
    const seen = { [about]: (await getSitePart(env.deps, owner, about)).rev };
    const changes = [{ ...rename, page: env.about.id }];
    await expect(changeSite(env.deps, owner, { changes, seen: {} })).rejects.toMatchObject({
      code: "conflict",
    });
    const { seen: next } = await changeSite(env.deps, owner, { changes, seen });
    await expect(changeSite(env.deps, ai, { changes, seen })).rejects.toMatchObject({
      code: "conflict",
      message: "This part changed, look again",
    });
    await changeSite(env.deps, ai, { changes, seen: next });
    expect((await getSiteDraft(env.deps, owner)).steps[0]?.viaAi).toBe(true);
  });

  it("refuses when the live page was changed after the caller looked", async () => {
    const seen = { [about]: (await getSitePart(env.deps, owner, about)).rev };
    env.advance(1000);
    await updatePage(env.deps, owner, env.about.id, { translations: env.about.translations });
    await expect(
      changeSite(env.deps, owner, { changes: [{ ...rename, page: env.about.id }], seen }),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("refuses a role without the right; the AI cannot throw away or undo a person's change", async () => {
    const changes = [{ ...rename, page: env.about.id }];
    await expect(env.change(changes, as("author"))).rejects.toMatchObject({ code: "forbidden" });
    await expect(getSiteDraft(env.deps, as("author"))).rejects.toMatchObject({ code: "forbidden" });
    const { step } = await env.change(changes);
    await expect(undoSiteChange(env.deps, ai, step)).rejects.toMatchObject({ code: "forbidden" });
    await expect(throwAwaySiteChanges(env.deps, ai)).rejects.toMatchObject({ code: "forbidden" });
    const own = await env.change(changes, ai);
    await expect(undoSiteChange(env.deps, ai, own.step)).rejects.toMatchObject({ code: "forbidden" });
  });
});
