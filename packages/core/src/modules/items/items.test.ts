import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { items } from "../../db/schema/index.js";
import type { ContentType } from "../../plugins/contract.js";
import { definePlugin } from "../../plugins/contract.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps, meanwhile } from "../content.test-utils.js";
import { itemReader } from "./items.public.js";
import { getItem, listItems, publishItem, saveItemDraft, unpublishItem } from "./items.service.js";

type Note = { title: string };
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as Partial<Note>)?.title === "string"
      ? { success: true as const, data: v as Note }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};

let note: ContentType<Note> | undefined;
createPluginRegistry([
  definePlugin({
    id: "notes",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Notes", what: "Short notes.", adds: "a notes list.", icon: "grid" },
    permissions: [
      { permission: "notes:edit_draft", roles: ["owner", "editor", "ai_assistant"] },
      { permission: "notes:publish", roles: ["owner", "editor"] },
    ],
    setup(ctx) {
      note = ctx.contentTypes.register({
        name: "note",
        label: "Notes",
        fields,
        edit: "notes:edit_draft",
        publish: "notes:publish",
      });
    },
  }),
]);
const type = note as ContentType<Note>;
const draft = (title: string, slug = "first") => ({ locale: "en", slug, data: { title } });

/** Counts the `item:afterChange` hook calls from now on. */
function countChanges(t: TestDeps) {
  const seen = { count: 0 };
  t.deps.hooks.on("item:afterChange", () => void seen.count++);
  return seen;
}

describe("item drafts", () => {
  it("the AI creates and edits a draft; it is audited and not live", async () => {
    const t = await contentTestDeps();
    const made = await saveItemDraft(t.deps, aiAs(), type, draft("Hello"));
    expect(made).toMatchObject({
      type: "notes:note",
      status: "draft",
      data: { title: "Hello" },
      publishedAt: null,
    });
    const edited = await saveItemDraft(t.deps, aiAs(), type, { id: made.id, ...draft("Hello again") });
    expect(edited.data).toEqual({ title: "Hello again" });
    expect(await auditRows(t, "item.create")).toMatchObject([{ viaAi: true, targetType: "notes:note" }]);
    expect(await itemReader(t.deps.db).items(type, "en")).toEqual([]);
  });

  it("the AI names only library photos; an old missing one never blocks an edit, nor a person's save", async () => {
    const t = await contentTestDeps();
    const gone = "01J00000000000000000000000";
    const withPhoto = (title: string) => ({ ...draft(title), data: { title, photos: [{ mediaId: gone }] } });
    await expect(saveItemDraft(t.deps, aiAs(), type, withPhoto("Vase"))).rejects.toMatchObject({
      code: "validation",
      fields: { "data.photos.0.mediaId": [`No image with id ${gone}`] },
    });
    const { id } = await saveItemDraft(t.deps, as("editor"), type, withPhoto("Vase"));
    const edited = await saveItemDraft(t.deps, aiAs(), type, { id, ...withPhoto("Blue vase") });
    expect(edited.data.title).toBe("Blue vase");
  });

  it("checks the data with the type's schema and the slug per locale", async () => {
    const t = await contentTestDeps();
    await expect(saveItemDraft(t.deps, as("editor"), type, draft(5 as never))).rejects.toMatchObject({
      code: "validation",
      fields: { title: ["Required"] },
    });
    await expect(
      saveItemDraft(t.deps, as("editor"), type, { ...draft("x"), slug: "Bad Slug" }),
    ).rejects.toMatchObject({
      code: "validation",
    });
    await saveItemDraft(t.deps, as("editor"), type, draft("One"));
    await expect(saveItemDraft(t.deps, as("editor"), type, draft("Two"))).rejects.toMatchObject({
      code: "conflict",
    });
    expect(await saveItemDraft(t.deps, as("editor"), type, { ...draft("Two"), locale: "fa" })).toMatchObject({
      locale: "fa",
    });
  });

  it("never overwrites a draft saved after the caller read it", async () => {
    const t = await contentTestDeps();
    const read = await saveItemDraft(t.deps, as("editor"), type, draft("One"));
    t.clock.advance(1000);
    const base = { id: read.id, baseRevision: read.updatedAt };
    const mine = await saveItemDraft(t.deps, as("editor"), type, { ...base, ...draft("Mine") });
    await expect(saveItemDraft(t.deps, aiAs(), type, { ...base, ...draft("Late") })).rejects.toMatchObject({
      code: "conflict",
      message: "The item changed. Read it again, then make your change.",
    });
    expect(await getItem(t.deps, as("editor"), type, read.id)).toEqual(mine);
    expect(await auditRows(t, "item.save_draft")).toHaveLength(1);
  });

  it("a save answers with its own version, also when somebody saves right after it", async () => {
    const t = await contentTestDeps();
    const off = t.deps.hooks.on("item:afterChange", async ({ id }) => {
      off();
      t.clock.advance(1000);
      await saveItemDraft(t.deps, aiAs(), type, { id, ...draft("Later") });
    });
    const mine = await saveItemDraft(t.deps, as("editor"), type, draft("Mine"));
    expect(mine).toMatchObject({ data: { title: "Mine" } });
    await expect(publishItem(t.deps, as("editor"), type, mine.id, mine.updatedAt)).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("two saves at the same moment: the second is refused", async () => {
    const t = await contentTestDeps();
    const { id } = await saveItemDraft(t.deps, as("editor"), type, draft("One"));
    meanwhile(t, () => {
      t.clock.advance(1000);
      return saveItemDraft(t.deps, as("editor"), type, { id, ...draft("First") });
    });
    await expect(saveItemDraft(t.deps, aiAs(), type, { id, ...draft("Second") })).rejects.toMatchObject({
      code: "conflict",
    });
    expect(await getItem(t.deps, as("editor"), type, id)).toMatchObject({ data: { title: "First" } });
  });

  it("refuses people without the type's edit permission", async () => {
    const t = await contentTestDeps();
    await expect(saveItemDraft(t.deps, as("author"), type, draft("x"))).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(listItems(t.deps, as("author"), type)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("publishing items", () => {
  it("a person publishes; visitors read the live copy, never later drafts", async () => {
    const t = await contentTestDeps();
    const made = await saveItemDraft(t.deps, as("editor"), type, draft("Live"));
    expect(await publishItem(t.deps, as("editor"), type, made.id)).toMatchObject({ status: "published" });
    await saveItemDraft(t.deps, as("editor"), type, { id: made.id, ...draft("Not yet live") });
    expect(await getItem(t.deps, as("editor"), type, made.id)).toMatchObject({ status: "changed" });
    const read = itemReader(t.deps.db);
    expect(await read.item(type, "en", "first")).toMatchObject({ data: { title: "Live" } });
    expect(await read.item(type, "fa", "first")).toBeNull();
    await unpublishItem(t.deps, as("editor"), type, made.id);
    expect(await read.items(type, "en")).toEqual([]);
  });

  it("a draft save never moves a live item to another address", async () => {
    const t = await contentTestDeps();
    const made = await saveItemDraft(t.deps, as("editor"), type, draft("Live"));
    await publishItem(t.deps, as("editor"), type, made.id);
    await expect(
      saveItemDraft(t.deps, aiAs(), type, { id: made.id, ...draft("Live", "moved") }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(await itemReader(t.deps.db).item(type, "en", "first")).not.toBeNull();
  });

  it("the AI can never publish or unpublish, whatever its user's role", async () => {
    const t = await contentTestDeps();
    const made = await saveItemDraft(t.deps, as("owner"), type, draft("Mine"));
    await expect(publishItem(t.deps, aiAs("owner"), type, made.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(unpublishItem(t.deps, aiAs("owner"), type, made.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    expect(await itemReader(t.deps.db).items(type, "en")).toEqual([]);
  });

  it("only the version the caller checked goes live", async () => {
    const t = await contentTestDeps();
    const checked = await saveItemDraft(t.deps, as("editor"), type, draft("Checked"));
    t.clock.advance(1000);
    const newer = await saveItemDraft(t.deps, aiAs(), type, { id: checked.id, ...draft("Not checked") });
    const changes = countChanges(t);
    await expect(
      publishItem(t.deps, as("editor"), type, checked.id, checked.updatedAt),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(await getItem(t.deps, as("editor"), type, checked.id)).toMatchObject({ status: "draft" });
    expect(await auditRows(t, "item.publish")).toEqual([]);
    expect(changes.count).toBe(0);
    expect(await publishItem(t.deps, as("editor"), type, checked.id, newer.updatedAt)).toMatchObject({
      status: "published",
      data: { title: "Not checked" },
    });
  });

  it("a draft saved, or an item removed, while it is published leaves nothing done", async () => {
    for (const [other, savedByOther] of [
      ["save", 1],
      ["remove", 0],
    ] as const) {
      const t = await contentTestDeps();
      const { id } = await saveItemDraft(t.deps, as("editor"), type, draft("Checked"));
      const changes = countChanges(t);
      meanwhile(t, () => {
        t.clock.advance(1000);
        return other === "save"
          ? saveItemDraft(t.deps, aiAs(), type, { id, ...draft("Not checked") })
          : t.deps.db.delete(items).where(eq(items.id, id));
      });
      await expect(publishItem(t.deps, as("editor"), type, id)).rejects.toMatchObject({ code: "conflict" });
      expect(await itemReader(t.deps.db).items(type, "en")).toEqual([]);
      expect(await auditRows(t, "item.publish")).toEqual([]);
      expect(changes.count).toBe(savedByOther);
    }
  });

  it("an item of another type is not found", async () => {
    const t = await contentTestDeps();
    const made = await saveItemDraft(t.deps, as("editor"), type, draft("x"));
    const other = { ...type, id: "notes:other" };
    await expect(getItem(t.deps, as("editor"), other, made.id)).rejects.toMatchObject({ code: "not_found" });
  });
});
