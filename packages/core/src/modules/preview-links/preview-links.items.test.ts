import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { guestAnswers, items, previewLinks } from "../../db/schema/index.js";
import type { ContentType } from "../../plugins/contract.js";
import { definePlugin } from "../../plugins/contract.js";
import { itemPages } from "../../plugins/item-pages.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps, meanwhile } from "../content.test-utils.js";
import { getItem, publishItem, saveItemDraft, unpublishItem } from "../items/items.service.js";
import { deleteItemForever, restoreItem, trashItem } from "../items/items.trash.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { updateSettings } from "../settings/settings.service.js";
import { answerPreviewLink, itemGuestLinks } from "./preview-links.answer.js";
import { viewPreviewItem } from "./preview-links.read.js";
import {
  createPreviewLink,
  listPreviewLinks,
  openPreviewLink,
  revokePreviewLink,
} from "./preview-links.service.js";

// Guest preview links of draft plugin items whose content type has a public page (ADR 0041, ADR 0042).

type Book = { title: string };
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as Partial<Book>)?.title === "string"
      ? { success: true as const, data: v as Book }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};

const types: { book?: ContentType<Book>; note?: ContentType<Book> } = {};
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
          view: ({ item }) => ({ title: item.data.title, data: { title: item.data.title } }),
          template: "<h1>{{item.title}}</h1>",
        },
      });
      // No `page`: its items have no public page, so no guest link either.
      types.note = ctx.contentTypes.register({ name: "note", label: "Notes", ...perms });
    },
  }),
]);
const book = types.book as ContentType<Book>;
const note = types.note as ContentType<Book>;
const owner = as("owner");

async function site(on = true): Promise<TestDeps> {
  const t = await contentTestDeps();
  const set = { locales: ["en", "fa"], defaultLocale: "en", ...(on && { plugins: { shelf: "on" } }) };
  await updateSettings(t.deps, owner, set as Parameters<typeof updateSettings>[2]);
  return t;
}

const draftOf = (t: TestDeps, type = book) =>
  saveItemDraft(t.deps, owner, type, { locale: "en", slug: "dune", data: { title: "Dune" } });
const share = (t: TestDeps, id: string, extra = {}) =>
  createPreviewLink(t.deps, owner, { kind: "item", id, locale: "en", ...extra }, plugins);
const linkCount = async (t: TestDeps) => (await t.deps.db.select().from(previewLinks)).length;

async function view(t: TestDeps, id: string, locale: "en" | "fa" = "en") {
  const { settings } = await loadStoredSettings(t.deps);
  return viewPreviewItem(t.deps, settings, itemPages(plugins), id, locale);
}

describe("guest preview links of plugin items", () => {
  it("shares a draft item in its own language and shows it through the type's page view", async () => {
    const t = await site();
    const item = await draftOf(t);
    const { link, path } = await share(t, item.id);
    expect(link).toMatchObject({ kind: "item", targetId: item.id, locale: "en" });
    expect(await openPreviewLink(t.deps, path.split("/").pop() as string)).toMatchObject({ kind: "item" });
    expect((await view(t, item.id))?.view.title).toBe("Dune");
    expect(await auditRows(t, "preview_link.create")).toHaveLength(1);
    await expect(share(t, item.id, { locale: "fa" })).rejects.toMatchObject({ code: "validation" });
  });

  it("refuses a content type without a public page, and an item while its plugin is off", async () => {
    const t = await site();
    const plain = await draftOf(t, note);
    await expect(share(t, plain.id)).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringContaining("no public page"),
    });
    const off = await site(false);
    const item = await draftOf(off);
    await expect(share(off, item.id)).rejects.toMatchObject({ code: "conflict" });
    expect(await linkCount(off)).toBe(0);
  });

  it("refuses the AI and a person without the type's edit permission", async () => {
    const t = await site();
    const item = await draftOf(t);
    const ai = aiAs("owner");
    await expect(
      createPreviewLink(t.deps, ai, { kind: "item", id: item.id, locale: "en" }, plugins),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(listPreviewLinks(t.deps, ai, { kind: "item", id: item.id }, plugins)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      createPreviewLink(t.deps, as("author"), { kind: "item", id: item.id, locale: "en" }, plugins),
    ).rejects.toMatchObject({ code: "forbidden" });
    const { link } = await share(t, item.id);
    await expect(revokePreviewLink(t.deps, as("author"), link.id, plugins)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("ends the links for good when the item is published, and refuses an item whose live copy is its draft", async () => {
    const t = await site();
    const item = await draftOf(t);
    await share(t, item.id);
    await publishItem(t.deps, owner, book, item.id);
    expect(await linkCount(t)).toBe(0);
    await expect(share(t, item.id)).rejects.toMatchObject({ code: "conflict" });
    await unpublishItem(t.deps, owner, book, item.id);
    expect(await linkCount(t)).toBe(0);
  });

  it("shows the change of a live item, asks no answer about it, and ends when it goes live", async () => {
    const t = await site();
    const { id, locale, slug } = await draftOf(t);
    await publishItem(t.deps, owner, book, id);
    t.clock.advance(1000);
    await saveItemDraft(t.deps, owner, book, { id, locale, slug, data: { title: "Dune Messiah" } });
    await expect(share(t, id, { asksAnswer: true })).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringContaining("not live yet"),
    });
    const { path } = await share(t, id);
    expect((await view(t, id))?.view.title).toBe("Dune Messiah");
    expect((await getItem(t.deps, owner, book, id)).status).toBe("changed");
    await publishItem(t.deps, owner, book, id);
    expect(await openPreviewLink(t.deps, path.split("/").pop() as string)).toBeNull();
    expect(await view(t, id)).toBeNull();
  });

  it("ends the links for good when the item goes to the trash, and refuses to share it there", async () => {
    const t = await site();
    const item = await draftOf(t);
    const { path } = await share(t, item.id);
    await trashItem(t.deps, owner, book, item.id);
    expect(await openPreviewLink(t.deps, path.split("/").pop() as string)).toBeNull();
    expect(await view(t, item.id)).toBeNull();
    await expect(share(t, item.id)).rejects.toMatchObject({ code: "conflict" });
    await restoreItem(t.deps, owner, book, item.id);
    expect(await linkCount(t)).toBe(0);
  });

  it("a guest's answer goes with an item deleted for good", async () => {
    const t = await site();
    const item = await draftOf(t);
    const { path } = await share(t, item.id, { asksAnswer: true });
    await answerPreviewLink(t.deps, path.split("/").pop() as string, { decision: "approve" });
    await trashItem(t.deps, owner, book, item.id);
    expect(await t.deps.db.select().from(guestAnswers)).toHaveLength(1);
    await deleteItemForever(t.deps, owner, book, item.id);
    expect(await t.deps.db.select().from(guestAnswers)).toEqual([]);
  });

  it("keeps the links when the publish is refused, as the draft changed after the check", async () => {
    const t = await site();
    const { id, locale, slug, data } = await draftOf(t);
    await share(t, id);
    meanwhile(t, () => {
      t.clock.advance(1000);
      return saveItemDraft(t.deps, owner, book, { id, locale, slug, data });
    });
    await expect(publishItem(t.deps, owner, book, id)).rejects.toMatchObject({ code: "conflict" });
    expect(await linkCount(t)).toBe(1);
  });

  it("refuses a share that a publish overtook between the read and the write", async () => {
    const t = await site();
    const item = await draftOf(t);
    const db = t.deps.db;
    const racing = new Proxy(db, {
      get(target, key, receiver) {
        if (key !== "batch") return Reflect.get(target, key, receiver);
        return async (statements: Parameters<typeof db.batch>[0]) => {
          await target
            .update(items)
            .set({ published: { title: "Dune" }, updatedAt: "2026-01-02T00:00:00.000Z" })
            .where(eq(items.id, item.id));
          return target.batch(statements);
        };
      },
    });
    await expect(
      createPreviewLink(
        { ...t.deps, db: racing },
        owner,
        { kind: "item", id: item.id, locale: "en" },
        plugins,
      ),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(await linkCount(t)).toBe(0);
    expect(await auditRows(t, "preview_link.create")).toHaveLength(0);
  });

  it("shows nothing for a live item, an item saved in another language or while the plugin is off", async () => {
    const t = await site();
    const item = await draftOf(t);
    expect(await view(t, item.id, "fa")).toBeNull();
    await updateSettings(t.deps, owner, { plugins: { shelf: "off" } });
    expect(await view(t, item.id)).toBeNull();
    await updateSettings(t.deps, owner, { plugins: { shelf: "on" } });
    expect(await view(t, item.id)).not.toBeNull();
    await publishItem(t.deps, owner, book, item.id);
    expect(await view(t, item.id)).toBeNull();
  });
});

describe("itemGuestLinks", () => {
  it("gives the plugin the open links and, by their link, the answers, also after a publish", async () => {
    const t = await site();
    const { id } = await draftOf(t);
    const asked = await share(t, id, { asksAnswer: true });
    const waiting = await share(t, id, { asksAnswer: true });
    await answerPreviewLink(t.deps, asked.path.split("/").pop() as string, { decision: "approve" });

    const read = await itemGuestLinks(t.deps, owner, book, id);
    expect(read.links.map((l) => l.id)).toEqual([waiting.link.id]);
    expect(read.answers).toMatchObject([{ linkId: asked.link.id, decision: "approve", targetId: id }]);

    await publishItem(t.deps, owner, book, id);
    const later = await itemGuestLinks(t.deps, owner, book, id);
    expect(later.links).toEqual([]);
    expect(later.answers).toHaveLength(1);
  });

  it("is for people who may edit that type, and for that type's items only", async () => {
    const t = await site();
    const { id } = await draftOf(t);
    for (const actor of [aiAs("owner"), as("author")]) {
      await expect(itemGuestLinks(t.deps, actor, book, id)).rejects.toMatchObject({ code: "forbidden" });
    }
    await expect(itemGuestLinks(t.deps, owner, note, id)).rejects.toMatchObject({ code: "not_found" });
  });
});
