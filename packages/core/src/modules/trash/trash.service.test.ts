import type { Role } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog, pages, posts, postTranslations, revisions, users } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { deleteForever, emptyTrash, purgeOldTrash, TRASH_KEEP_DAYS } from "./trash.service.js";

const AUTHOR = "01J00000000000000000000001";
const as = (role: Role): Actor => ({ type: "user", userId: AUTHOR, role });
const editor = as("editor");
const DAY = 86_400_000;

let t: TestDeps;
let n = 0;
const nextId = () => `01J0000000000000000000${String(++n).padStart(4, "0")}`;

/** A post with a translation and a revision; trashed at `trashedAt` (null: live). */
async function addPost(trashedAt: string | null = t.clock.now()): Promise<string> {
  const id = nextId();
  const at = t.clock.now();
  await t.deps.db.insert(posts).values({ id, authorId: AUTHOR, createdAt: at, updatedAt: at, trashedAt });
  const body = { type: "doc" as const, content: [] };
  await t.deps.db
    .insert(postTranslations)
    .values({ postId: id, locale: "en", title: "Hello", slug: `p-${id}`, body });
  await t.deps.db
    .insert(revisions)
    .values({ id: nextId(), entityType: "post", entityId: id, snapshot: {}, createdAt: at });
  return id;
}
async function addPage(trashedAt: string | null = t.clock.now()): Promise<string> {
  const id = nextId();
  await t.deps.db
    .insert(pages)
    .values({ id, authorId: AUTHOR, createdAt: t.clock.now(), updatedAt: t.clock.now(), trashedAt });
  return id;
}
const exists = async (id: string) =>
  (await t.deps.db.select().from(posts).where(eq(posts.id, id))).length > 0;
const audited = (action: string) => t.deps.db.select().from(auditLog).where(eq(auditLog.action, action));

beforeEach(async () => {
  t = await createTestDeps();
  await t.deps.db.insert(users).values({
    id: AUTHOR,
    username: "editor",
    email: "editor@example.test",
    displayName: "Editor",
    createdAt: t.clock.now(),
  });
});

describe("deleteForever", () => {
  it("deletes a trashed post with its translations, revisions and guest links, and audits it", async () => {
    const id = await addPost();
    t.queries.length = 0;
    await deleteForever(t.deps, editor, "post", id);
    expect(t.queries).toHaveLength(5);
    expect(await exists(id)).toBe(false);
    expect(await t.deps.db.select().from(postTranslations)).toHaveLength(0);
    expect(await t.deps.db.select().from(revisions)).toHaveLength(0);
    expect((await audited("post.delete"))[0]).toMatchObject({ targetId: id, actorId: AUTHOR });
  });

  it("refuses a live post and keeps it", async () => {
    const id = await addPost(null);
    await expect(deleteForever(t.deps, editor, "post", id)).rejects.toMatchObject({ code: "conflict" });
    expect(await exists(id)).toBe(true);
    expect(await t.deps.db.select().from(revisions)).toHaveLength(1);
  });

  it("refuses an author, who may not delete", async () => {
    const id = await addPost();
    await expect(deleteForever(t.deps, as("author"), "post", id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("refuses an AI client acting for the owner", async () => {
    const id = await addPage();
    const ai: Actor = { type: "ai", userId: AUTHOR, role: "owner", clientId: "client" };
    await expect(deleteForever(t.deps, ai, "page", id)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("emptyTrash", () => {
  it("deletes trashed pages in batches and says when more are left", async () => {
    const live = await addPage(null);
    for (let i = 0; i < 3; i++) await addPage();
    t.queries.length = 0;
    expect(await emptyTrash(t.deps, editor, "page", 2)).toEqual({ deleted: 2, more: true });
    expect(t.queries).toHaveLength(6);
    expect(await emptyTrash(t.deps, editor, "page", 2)).toEqual({ deleted: 1, more: false });
    expect((await t.deps.db.select().from(pages)).map((p) => p.id)).toEqual([live]);
    expect((await audited("page.empty_trash"))[0]?.meta).toMatchObject({ count: 2 });
  });

  it("writes no audit row when the trash is empty", async () => {
    expect(await emptyTrash(t.deps, editor, "post")).toEqual({ deleted: 0, more: false });
    expect(await audited("post.empty_trash")).toHaveLength(0);
  });
});

describe("purgeOldTrash", () => {
  it(`deletes what sat in the trash for ${TRASH_KEEP_DAYS} days and keeps newer items`, async () => {
    const old = await addPost();
    t.clock.advance(10 * DAY);
    const recent = await addPost();
    t.clock.advance((TRASH_KEEP_DAYS - 5) * DAY);
    expect(await purgeOldTrash(t.deps)).toBe(1);
    expect(await exists(old)).toBe(false);
    expect(await exists(recent)).toBe(true);
    expect((await audited("post.purge_trash"))[0]).toMatchObject({ actorType: "system", actorId: null });
  });

  it("runs three queries when nothing is old, and is safe to run again", async () => {
    await addPost();
    t.queries.length = 0;
    expect(await purgeOldTrash(t.deps)).toBe(0);
    expect(t.queries).toHaveLength(3);
    expect(await purgeOldTrash(t.deps)).toBe(0);
  });
});
