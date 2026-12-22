import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { auditLog, items } from "../../db/schema/index.js";
import { type ContentType, definePlugin } from "../../plugins/contract.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps, meanwhile } from "../content.test-utils.js";
import { purgeOldTrash, TRASH_KEEP_DAYS } from "../trash/trash.service.js";
import { getItem, listItems, publishItem, saveItemDraft, unpublishItem } from "./items.service.js";
import { deleteItemForever, listTrashedItems, restoreItem, trashItem } from "./items.trash.js";

type Memo = { title: string };
const fields = { safeParse: (v: unknown) => ({ success: true as const, data: v as Memo }) };
let memo: ContentType<Memo> | undefined;
createPluginRegistry([
  definePlugin({
    id: "memos",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Memos", what: "Short memos.", adds: "a memo list.", icon: "grid" },
    permissions: [
      { permission: "memos:edit_draft", roles: ["owner", "editor", "author", "ai_assistant"] },
      { permission: "memos:publish", roles: ["owner", "editor"] },
    ],
    setup(ctx) {
      const rights = { edit: "memos:edit_draft", publish: "memos:publish" };
      memo = ctx.contentTypes.register({ name: "memo", label: "Memos", fields, ...rights });
    },
  }),
]);
const type = memo as ContentType<Memo>;
const editor = as("editor");
const DAY = 86_400_000;

let t: TestDeps;
let id: string;
const draft = (slug = "first") => ({ locale: "en", slug, data: { title: "Hello" } });
const ids = async (list: Promise<{ id: string }[]>) => (await list).map((i) => i.id);
const conflict = (message: string) => ({ code: "conflict", message: expect.stringContaining(message) });

beforeEach(async () => {
  t = await contentTestDeps();
  id = (await saveItemDraft(t.deps, editor, type, draft())).id;
});

describe("the trash of plugin items", () => {
  it("hides an item from lists and reads, and puts it back as the draft it was", async () => {
    const seen: string[] = [];
    t.deps.hooks.on("item:afterChange", (e) => void seen.push(e.id));
    await trashItem(t.deps, editor, type, id);
    expect(await listItems(t.deps, editor, type)).toEqual([]);
    await expect(getItem(t.deps, editor, type, id)).rejects.toMatchObject({ code: "not_found" });
    expect(await ids(listTrashedItems(t.deps, editor, type))).toEqual([id]);

    await restoreItem(t.deps, editor, type, id);
    expect(await getItem(t.deps, editor, type, id)).toMatchObject({ status: "draft", slug: "first" });
    expect(await listTrashedItems(t.deps, editor, type)).toEqual([]);
    expect(await auditRows(t, "item.trash")).toMatchObject([{ targetType: "memos:memo", targetId: id }]);
    expect(await auditRows(t, "item.restore")).toHaveLength(1);
    expect(seen).toEqual([id, id]);
  });

  it("refuses a live item until it is off the site", async () => {
    await publishItem(t.deps, editor, type, id);
    await expect(trashItem(t.deps, editor, type, id)).rejects.toMatchObject(conflict("take it off the site"));
    await unpublishItem(t.deps, editor, type, id);
    await trashItem(t.deps, editor, type, id);
    expect(await listItems(t.deps, editor, type)).toEqual([]);
  });

  it("an item published at the same moment stays live and out of the trash", async () => {
    meanwhile(t, () => publishItem(t.deps, editor, type, id));
    await expect(trashItem(t.deps, editor, type, id)).rejects.toMatchObject({ code: "conflict" });
    const [row] = await t.deps.db.select().from(items).where(eq(items.id, id));
    expect(row).toMatchObject({ trashedAt: null, published: { title: "Hello" } });
  });

  it("a save or publish at the same moment does not reach a trashed item", async () => {
    for (const change of [
      () => saveItemDraft(t.deps, editor, type, { id, ...draft("moved") }),
      () => publishItem(t.deps, editor, type, id),
    ]) {
      meanwhile(t, () => trashItem(t.deps, editor, type, id));
      await expect(change()).rejects.toMatchObject({ code: "conflict" });
      await expect(change()).rejects.toMatchObject(conflict("put it back"));
      await restoreItem(t.deps, editor, type, id);
    }
    expect(await getItem(t.deps, editor, type, id)).toMatchObject({ status: "draft", slug: "first" });
  });

  it("an item trashed at the same moment is not taken off the site again", async () => {
    await publishItem(t.deps, editor, type, id);
    meanwhile(t, async () => {
      await unpublishItem(t.deps, editor, type, id);
      await trashItem(t.deps, editor, type, id);
    });
    await expect(unpublishItem(t.deps, editor, type, id)).rejects.toMatchObject({ code: "conflict" });
    expect(await auditRows(t, "item.unpublish")).toHaveLength(1);
  });

  it("keeps the slug until the item is deleted for good, and says where it is", async () => {
    await trashItem(t.deps, editor, type, id);
    await expect(saveItemDraft(t.deps, editor, type, draft())).rejects.toMatchObject(
      conflict("in the trash"),
    );
    await deleteItemForever(t.deps, editor, type, id);
    expect(await saveItemDraft(t.deps, editor, type, draft())).toMatchObject({ slug: "first" });
    expect(await auditRows(t, "item.delete")).toMatchObject([{ targetId: id }]);
  });

  it("deletes for good only from the trash, and only an item of the type", async () => {
    await expect(deleteItemForever(t.deps, editor, type, id)).rejects.toMatchObject(conflict("in the trash"));
    await trashItem(t.deps, editor, type, id);
    const other = { ...type, id: "memos:other" };
    await expect(deleteItemForever(t.deps, editor, other, id)).rejects.toMatchObject({ code: "not_found" });
    expect(await ids(listTrashedItems(t.deps, editor, type))).toEqual([id]);
  });

  it("is for people with the type's publish permission, never the AI", async () => {
    for (const actor of [aiAs("owner"), as("author")]) {
      for (const change of [trashItem, restoreItem, deleteItemForever])
        await expect(change(t.deps, actor, type, id)).rejects.toMatchObject({ code: "forbidden" });
      await expect(listTrashedItems(t.deps, actor, type)).rejects.toMatchObject({ code: "forbidden" });
    }
    expect(await ids(listItems(t.deps, editor, type))).toEqual([id]);
  });

  it(`the weekly job deletes what sat there for ${TRASH_KEEP_DAYS} days`, async () => {
    const kept = await saveItemDraft(t.deps, editor, type, draft("second"));
    await trashItem(t.deps, editor, type, id);
    t.clock.advance((TRASH_KEEP_DAYS + 1) * DAY);
    await trashItem(t.deps, editor, type, kept.id);
    expect(await purgeOldTrash(t.deps)).toBe(1);
    expect(await ids(listTrashedItems(t.deps, editor, type))).toEqual([kept.id]);
    const rows = await t.deps.db.select().from(auditLog).where(eq(auditLog.action, "item.purge_trash"));
    expect(rows).toMatchObject([{ actorType: "system", targetType: "item", meta: { ids: [id] } }]);
  });
});
