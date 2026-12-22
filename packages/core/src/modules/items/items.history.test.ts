import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { items, revisions } from "../../db/schema/index.js";
import { type ContentType, definePlugin } from "../../plugins/contract.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps, meanwhile } from "../content.test-utils.js";
import { purgeOldTrash, TRASH_KEEP_DAYS } from "../trash/trash.service.js";
import { listItemRevisions, restoreItemRevision } from "./items.history.js";
import { getItem, publishItem, saveItemDraft, unpublishItem } from "./items.service.js";
import { deleteItemForever, trashItem } from "./items.trash.js";

type Card = { title: string };
/** The longest title the app takes: an update of the app may lower it. */
let longest = 100;
const fields = {
  safeParse: (v: unknown) =>
    (v as Card).title.length <= longest
      ? { success: true as const, data: v as Card }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Too long" }] } },
};
let card: ContentType<Card> | undefined;
createPluginRegistry([
  definePlugin({
    id: "cards",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Cards", what: "Short cards.", adds: "a card list.", icon: "grid" },
    permissions: [
      { permission: "cards:edit_draft", roles: ["owner", "editor", "author", "ai_assistant"] },
      { permission: "cards:publish", roles: ["owner", "editor"] },
    ],
    setup(ctx) {
      const rights = { edit: "cards:edit_draft", publish: "cards:publish" };
      card = ctx.contentTypes.register({ name: "card", label: "Cards", fields, ...rights });
    },
  }),
]);
const type = card as ContentType<Card>;
const editor = as("editor");
const author = as("author");

let t: TestDeps;
let id: string;
const save = (data: Card, slug = "first", actor = editor) => {
  t.clock.advance(1000);
  return saveItemDraft(t.deps, actor, type, { id, locale: "en", slug, data });
};
const versions = () => listItemRevisions(t.deps, editor, type, id);
const newest = async () => (await versions())[0]?.id ?? "";
const read = () => getItem(t.deps, editor, type, id);
const bringBack = (version: string, actor = author, baseRevision?: string) =>
  restoreItemRevision(t.deps, actor, type, id, version, baseRevision);
const stored = () => t.deps.db.select().from(revisions).where(eq(revisions.entityId, id));

beforeEach(async () => {
  longest = 100;
  t = await contentTestDeps();
  id = (await saveItemDraft(t.deps, editor, type, { locale: "en", slug: "first", data: { title: "One" } }))
    .id;
});

describe("older versions of plugin items", () => {
  it("keeps the draft before each save, the newest first, and says when the AI made the change", async () => {
    expect(await versions()).toEqual([]);
    await save({ title: "Two" });
    await save({ title: "Three" }, "first", aiAs());
    expect(await versions()).toMatchObject([{ viaAi: true }, { viaAi: false, authorId: editor.userId }]);
  });

  it("keeps the last 20", async () => {
    for (let n = 0; n < 22; n++) await save({ title: `Save ${n}` });
    expect(await stored()).toHaveLength(20);
  });

  it("keeps nothing for a save that changes nothing, so a sync does not push out the real versions", async () => {
    await save({ title: "Two" });
    for (let n = 0; n < 21; n++) await save({ title: "Two" });
    expect(await versions()).toHaveLength(1);
    await save({ title: "Two" }, "second");
    expect(await versions()).toHaveLength(2);
    expect((await bringBack((await versions())[1]?.id ?? "")).data).toEqual({ title: "One" });
  });

  it("a plugin job without a user of the site saves again, and the version names nobody", async () => {
    const job = as("editor", "01J0000000000000000000NONE");
    await save({ title: "Two" }, "first", job);
    await save({ title: "Three" }, "first", job);
    expect(await versions()).toMatchObject([{ authorId: null }, { authorId: null }]);
    expect((await bringBack(await newest())).data).toEqual({ title: "Two" });
    expect(await versions()).toMatchObject([{ authorId: author.userId }, {}, {}]);
  });

  it("brings one back as the draft, and the draft it replaced can come back too", async () => {
    await save({ title: "Two" }, "second");
    const seen: string[] = [];
    t.deps.hooks.on("item:afterChange", (e) => void seen.push(e.id));
    t.clock.advance(1000);
    const revisionId = await newest();
    expect(await bringBack(revisionId)).toMatchObject({ slug: "first", data: { title: "One" } });
    t.clock.advance(1000);
    expect(await bringBack(await newest())).toMatchObject({ slug: "second", data: { title: "Two" } });
    expect(await auditRows(t, "item.restore_revision")).toMatchObject([
      { targetId: id, meta: { revisionId } },
      { targetId: id },
    ]);
    expect(seen).toEqual([id, id]);
  });

  it("never touches the live copy, so somebody who may only edit can do it", async () => {
    await save({ title: "Two" });
    await publishItem(t.deps, editor, type, id);
    expect(await bringBack(await newest())).toMatchObject({ status: "changed", data: { title: "One" } });
    const [row] = await t.deps.db.select().from(items).where(eq(items.id, id));
    expect(row?.published).toEqual({ title: "Two" });
  });

  it("refuses a version with another address while the item is live", async () => {
    await save({ title: "Two" }, "second");
    await publishItem(t.deps, editor, type, id);
    await expect(bringBack(await newest())).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringContaining("take it off the site"),
    });
    await unpublishItem(t.deps, editor, type, id);
    expect(await bringBack(await newest())).toMatchObject({ slug: "first" });
  });

  it("is refused to the AI and to people without the edit permission", async () => {
    await save({ title: "Two" });
    const version = await newest();
    await expect(bringBack(version, aiAs("owner"))).rejects.toMatchObject({ code: "forbidden" });
    const editorsOnly = { ...type, edit: type.publish };
    for (const change of [
      restoreItemRevision(t.deps, author, editorsOnly, id, version),
      listItemRevisions(t.deps, author, editorsOnly, id),
    ])
      await expect(change).rejects.toMatchObject({ code: "forbidden" });
    expect((await read()).data).toEqual({ title: "Two" });
  });

  it("never replaces a save the caller did not see, made before the call or while it runs", async () => {
    const { updatedAt } = await save({ title: "Two" });
    const version = await newest();
    meanwhile(t, () => save({ title: "Theirs" }));
    await expect(bringBack(version, editor, updatedAt)).rejects.toMatchObject({ code: "conflict" });
    await expect(bringBack(version, editor, updatedAt)).rejects.toMatchObject({
      code: "conflict",
      message: "The item changed. Read it again, then make your change.",
    });
    expect((await read()).data).toEqual({ title: "Theirs" });
    expect(await stored()).toHaveLength(2);
  });

  it("refuses a version the app's schema does not take any more, and says why", async () => {
    await save({ title: "Two" });
    longest = 2;
    await expect(bringBack(await newest())).rejects.toMatchObject({
      code: "validation",
      message: "This version does not fit the app any more, so it cannot come back",
      fields: { title: ["Too long"] },
    });
    expect((await read()).data).toEqual({ title: "Two" });
  });

  it("finds only the versions of the item itself, and none in the trash", async () => {
    await save({ title: "Two" });
    const version = await newest();
    const data = { title: "Other" };
    const other = await saveItemDraft(t.deps, editor, type, { locale: "en", slug: "other", data });
    const missing = { code: "not_found" };
    await expect(restoreItemRevision(t.deps, editor, type, other.id, version)).rejects.toMatchObject(missing);
    const otherType = { ...type, id: "cards:other" };
    await expect(listItemRevisions(t.deps, editor, otherType, id)).rejects.toMatchObject(missing);
    await trashItem(t.deps, editor, type, id);
    await expect(versions()).rejects.toMatchObject(missing);
    await expect(bringBack(version)).rejects.toMatchObject({ code: "conflict" });
  });

  it("the versions go with an item deleted for good, by a person or by the weekly job", async () => {
    const versionsAfter = async (remove: () => Promise<unknown>) => {
      await trashItem(t.deps, editor, type, id);
      expect(await stored()).toHaveLength(1);
      await remove();
      return stored();
    };
    await save({ title: "Two" });
    expect(await versionsAfter(() => deleteItemForever(t.deps, editor, type, id))).toEqual([]);

    const data = { title: "Next" };
    id = (await saveItemDraft(t.deps, editor, type, { locale: "en", slug: "next", data })).id;
    await save({ title: "Two" }, "next");
    const later = async () => {
      t.clock.advance((TRASH_KEEP_DAYS + 1) * 86_400_000);
      await purgeOldTrash(t.deps);
    };
    expect(await versionsAfter(later)).toEqual([]);
  });
});
