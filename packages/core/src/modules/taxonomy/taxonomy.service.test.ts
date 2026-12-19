import type { Role } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog, posts, users } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import {
  createCategory,
  createTag,
  listCategoryTree,
  listTagList,
  removeCategory,
  removeTag,
  updateCategory,
  updateTag,
} from "./taxonomy.service.js";

const USER = "01J00000000000000000000001";
let t: TestDeps;
const as = (role: Role): Actor => ({ type: "user", userId: USER, role });
const editor = as("editor");
const author = as("author");
const aiOwner: Actor = { type: "ai", userId: USER, role: "owner", clientId: "c" };

const term = (slug: string, locale: "en" | "fa" = "en") => ({ locale, name: slug.toUpperCase(), slug });
const cat = (slug: string, parentId: string | null = null) =>
  createCategory(t.deps, editor, { parentId, translations: [term(slug)] });
const audited = (action: string) => t.deps.db.select().from(auditLog).where(eq(auditLog.action, action));

beforeEach(async () => {
  t = await createTestDeps();
  await t.deps.db
    .insert(users)
    .values({ id: USER, username: "one", displayName: "One", createdAt: t.clock.now() });
});

describe("categories", () => {
  it("stores icon and colour and keeps them on an update that does not name them", async () => {
    expect(await cat("plain")).toMatchObject({ icon: null, color: null });
    const made = await createCategory(t.deps, editor, {
      icon: "leaf",
      color: "mint",
      translations: [term("leaf")],
    });
    const renamed = await updateCategory(t.deps, editor, made.id, { translations: [term("leaf2")] });
    expect(renamed).toMatchObject({ icon: "leaf", color: "mint" });
    await updateCategory(t.deps, editor, made.id, { icon: null });
    const listed = (await listCategoryTree(t.deps, author)).find((c) => c.id === made.id);
    expect(listed).toMatchObject({ icon: null, color: "mint", translations: [term("leaf2")] });
  });

  it("writes the category, its translations and the audit row in one batch", async () => {
    t.queries.length = 0;
    const made = await cat("one");
    // Parent check (2), slug check (1), then the batch: audit, category, one translation.
    expect(t.queries).toHaveLength(6);
    expect(await audited("category.create")).toMatchObject([{ targetId: made.id }]);
  });

  it("nests up to 3 levels and refuses a 4th", async () => {
    const a = await cat("a");
    const b = await cat("b", a.id);
    const c = await cat("c", b.id);
    await expect(cat("d", c.id)).rejects.toMatchObject({ code: "conflict" });
  });

  it("refuses moves that make a cycle or pass the depth", async () => {
    const a = await cat("a");
    const b = await cat("b", a.id);
    const y = await cat("y", (await cat("x")).id);
    await expect(updateCategory(t.deps, editor, a.id, { parentId: b.id })).rejects.toMatchObject({
      code: "conflict",
    });
    await cat("z", y.id);
    await expect(updateCategory(t.deps, editor, a.id, { parentId: y.id })).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("refuses a slug used in the same language and allows it in another", async () => {
    await cat("dup");
    await expect(cat("dup")).rejects.toMatchObject({ code: "conflict" });
    await expect(createCategory(t.deps, editor, { translations: [term("dup", "fa")] })).resolves.toBeTruthy();
  });

  it("normalizes names in their language", async () => {
    const made = await createCategory(t.deps, editor, {
      translations: [{ locale: "fa", name: "كتاب", slug: "book" }],
    });
    expect(made.translations[0]?.name).toBe("کتاب");
  });

  it("deletes only an empty branch; its posts become uncategorized", async () => {
    const parent = await cat("parent");
    const child = await cat("child", parent.id);
    await expect(removeCategory(t.deps, editor, parent.id)).rejects.toMatchObject({ code: "conflict" });
    const at = t.clock.now();
    const post = { id: "01J00000000000000000000P01", authorId: USER, categoryId: child.id };
    await t.deps.db.insert(posts).values({ ...post, createdAt: at, updatedAt: at });
    await removeCategory(t.deps, editor, child.id);
    const [row] = await t.deps.db.select().from(posts).where(eq(posts.id, post.id));
    expect(row?.categoryId).toBeNull();
    expect(await audited("category.delete")).toHaveLength(1);
    await removeCategory(t.deps, editor, parent.id);
    expect(await listCategoryTree(t.deps, author)).toEqual([]);
  });

  it("refuses an author and the AI, even for the owner", async () => {
    for (const actor of [author, aiOwner]) {
      await expect(createCategory(t.deps, actor, { translations: [term("nope")] })).rejects.toMatchObject({
        code: "forbidden",
      });
    }
  });
});

describe("tags", () => {
  it("creates, updates, audits and deletes", async () => {
    const tag = await createTag(t.deps, editor, { translations: [term("t1")] });
    await expect(createTag(t.deps, editor, { translations: [term("t1")] })).rejects.toMatchObject({
      code: "conflict",
    });
    await updateTag(t.deps, editor, tag.id, { translations: [term("t1b")] });
    expect(await listTagList(t.deps, author)).toEqual([{ id: tag.id, translations: [term("t1b")] }]);
    await removeTag(t.deps, editor, tag.id);
    expect(await audited("tag.delete")).toHaveLength(1);
    await expect(removeTag(t.deps, editor, tag.id)).rejects.toMatchObject({ code: "not_found" });
  });

  it("refuses the AI", async () => {
    await expect(createTag(t.deps, aiOwner, { translations: [term("ai")] })).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});

describe("site:changed", () => {
  it("is emitted on each write", async () => {
    const seen: string[] = [];
    t.deps.hooks.on("site:changed", (e) => void seen.push(e.area));
    const made = await cat("hook");
    await removeCategory(t.deps, editor, made.id);
    expect(seen).toEqual(["taxonomy", "taxonomy"]);
  });
});
