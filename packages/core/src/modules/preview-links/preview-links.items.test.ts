import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { items, previewLinks } from "../../db/schema/index.js";
import type { ContentType } from "../../plugins/contract.js";
import { definePlugin } from "../../plugins/contract.js";
import { itemPages } from "../../plugins/item-pages.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps } from "../content.test-utils.js";
import { publishItem, saveItemDraft, unpublishItem } from "../items/items.service.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { updateSettings } from "../settings/settings.service.js";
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

  it("ends the links for good when the item is published, and refuses a live item", async () => {
    const t = await site();
    const item = await draftOf(t);
    await share(t, item.id);
    await publishItem(t.deps, owner, book, item.id);
    expect(await linkCount(t)).toBe(0);
    await expect(share(t, item.id)).rejects.toMatchObject({ code: "conflict" });
    await unpublishItem(t.deps, owner, book, item.id);
    expect(await linkCount(t)).toBe(0);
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
