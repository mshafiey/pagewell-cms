import { eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../testing/index.js";
import { batchGuard, batchGuardWith, type Db, guardedUpdatedAt, inIds, runBatch, runGuarded } from "./db.js";
import { categories, pages, users } from "./schema/index.js";

const NOW = "2026-01-01T00:00:00.000Z";
const LATER = "2026-01-02T00:00:00.000Z";
let db: Db;

const addUser = (id: string) =>
  db.insert(users).values({ id, username: id, email: `${id}@example.com`, displayName: id, createdAt: NOW });
const addPage = (id: string) =>
  db.insert(pages).values({ id, authorId: "u1", createdAt: NOW, updatedAt: NOW, status: "draft" });

beforeEach(async () => {
  db = await createTestDb();
  await addUser("u1");
});

describe("batch", () => {
  it("returns each statement's result in order", async () => {
    const [inserted, rows] = await db.batch([
      addUser("u2").returning({ id: users.id }),
      db.select().from(users),
    ]);
    expect(inserted).toEqual([{ id: "u2" }]);
    expect(rows.map((r) => r.id).sort()).toEqual(["u1", "u2"]);
  });

  it("writes nothing when one statement fails", async () => {
    await expect(runBatch(db, [addUser("u2"), addUser("u1")])).rejects.toThrow();
    expect(await db.$count(users)).toBe(1);
  });

  it("offers no interactive transactions", async () => {
    await expect(db.transaction(async () => undefined)).rejects.toThrow("db.batch");
  });

  it("refuses an empty batch", () => {
    expect(() => runBatch(db, [])).toThrow(RangeError);
  });
});

describe("guards", () => {
  it("rolls back a guarded batch whose guard is false", async () => {
    const ok = await runGuarded(db, [batchGuard(db, sql`1 = 0`), addUser("u2")]);
    expect(ok).toBe(false);
    expect(await db.$count(users)).toBe(1);
  });

  it("runs a guarded batch whose guard holds", async () => {
    expect(await runGuarded(db, [batchGuard(db, sql`1 = 1`), addUser("u2")])).toBe(true);
    expect(await db.$count(users)).toBe(2);
  });

  it("checks a guard with bound values", async () => {
    const exists = (id: string) => sql`EXISTS (SELECT 1 FROM users WHERE id = ${id})`;
    expect(await runGuarded(db, [batchGuardWith(db, exists("nobody")), addUser("u2")])).toBe(false);
    expect(await runGuarded(db, [batchGuardWith(db, exists("u1")), addUser("u3")])).toBe(true);
    expect(await db.$count(users)).toBe(2);
  });

  it("stops a write when the row changed since it was read", async () => {
    await addPage("p1");
    const seen = { status: "draft", updatedAt: NOW };
    const save = (next: string) =>
      db
        .update(pages)
        .set({ updatedAt: guardedUpdatedAt(seen, next) })
        .where(eq(pages.id, "p1"));
    expect(await runGuarded(db, [save(LATER)])).toBe(true);
    expect(await runGuarded(db, [save("2026-01-03T00:00:00.000Z")])).toBe(false);
    expect((await db.select().from(pages))[0]?.updatedAt).toBe(LATER);
  });

  it("passes on errors that are not a guard", async () => {
    await expect(runGuarded(db, [addUser("u1")])).rejects.toThrow();
  });
});

describe("queries", () => {
  it("matches a long id list with one bound value", async () => {
    const ids = Array.from({ length: 150 }, (_, i) => `c${i}`);
    await db.insert(categories).values(ids.map((id) => ({ id })));
    expect(await db.$count(categories, inIds(categories.id, ids.slice(0, 120)))).toBe(120);
  });

  it("returns raw rows as objects", async () => {
    expect(await db.all(sql`SELECT id, email FROM users`)).toEqual([{ id: "u1", email: "u1@example.com" }]);
    expect(await db.get(sql`SELECT id FROM users WHERE id = 'u1'`)).toEqual({ id: "u1" });
    expect(await db.get(sql`SELECT id FROM users WHERE id = 'none'`)).toBeUndefined();
  });

  it("keeps same-named columns of a join apart", async () => {
    await db.insert(categories).values([{ id: "parent" }, { id: "child", parentId: "parent" }]);
    const parent = alias(categories, "parent");
    const rows = await db
      .select({ child: categories.id, parent: parent.id })
      .from(categories)
      .innerJoin(parent, eq(categories.parentId, parent.id));
    expect(rows).toEqual([{ child: "child", parent: "parent" }]);
  });

  it("returns undefined from get() when no row matches", async () => {
    expect(await db.select().from(users).where(eq(users.id, "none")).get()).toBeUndefined();
  });

  it("supports relational queries", async () => {
    expect((await db.query.users.findFirst({ where: eq(users.id, "u1") }))?.email).toBe("u1@example.com");
  });

  it("reads JSON with json_each and ->>", async () => {
    const rows = await db.all<{ slug: string }>(
      sql`SELECT value ->> 'slug' AS slug FROM json_each(${JSON.stringify([{ slug: "a" }, { slug: "b" }])})`,
    );
    expect(rows.map((r) => r.slug)).toEqual(["a", "b"]);
  });
});

describe("search_index (FTS5)", () => {
  const add = (id: string, locale: string, title: string, body: string) =>
    db.run(sql`INSERT INTO search_index (entity_type, entity_id, locale, title, body)
      VALUES ('post', ${id}, ${locale}, ${title}, ${body})`);
  const search = (term: string) =>
    db.all<{ id: string; snippet: string }>(sql`SELECT entity_id AS id,
      snippet(search_index, 4, '[', ']', '…', 8) AS snippet
      FROM search_index WHERE search_index MATCH ${term} ORDER BY bm25(search_index)`);

  it("finds a left-to-right text and marks the match", async () => {
    await add("p1", "en", "Opening hours", "We open early on weekdays.");
    await add("p2", "en", "Menu", "Fresh bread every morning.");
    expect(await search("bread")).toEqual([{ id: "p2", snippet: "Fresh [bread] every morning." }]);
  });

  it("finds a right-to-left text", async () => {
    await add("p1", "fa", "ساعت کاری", "هر روز صبح نان تازه داریم.");
    expect((await search("نان")).map((r) => r.id)).toEqual(["p1"]);
  });

  it("ranks a title match first with bm25 weights", async () => {
    await add("p1", "en", "Notes", "A note about bread.");
    await add("p2", "en", "Bread", "Bread, bread and more bread.");
    expect((await search("bread")).map((r) => r.id)).toEqual(["p2", "p1"]);
  });
});
