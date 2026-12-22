// What core needs from every `Db` driver, as plain checks: each adapter runs them against its own
// database (Node SQLite, a file, local D1), so a gap between SQLite versions shows up in a test.
// No test framework here: a check throws when the driver breaks the contract.
import { eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  batchGuard,
  batchGuardWith,
  type Db,
  guardedUpdatedAt,
  inIds,
  runBatch,
  runGuarded,
} from "../db/db.js";
import { categories, pages, users } from "../db/schema/index.js";

/** One check. It gets a database with every core table and no rows. */
export type DbContractCheck = { name: string; run(db: Db): Promise<void> };

const NOW = "2026-01-01T00:00:00.000Z";
const LATER = "2026-01-02T00:00:00.000Z";

function same(actual: unknown, expected: unknown, what: string): void {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`${what}: expected ${e}, got ${a}`);
}

async function fails(run: () => Promise<unknown>, what: string): Promise<void> {
  try {
    await run();
  } catch {
    return;
  }
  throw new Error(`${what}: expected an error`);
}

const addUser = (db: Db, id: string) =>
  db.insert(users).values({ id, username: id, email: `${id}@example.com`, displayName: id, createdAt: NOW });
const addPage = (db: Db, id: string) =>
  db.insert(pages).values({ id, authorId: "u1", createdAt: NOW, updatedAt: NOW, status: "draft" });
const userCount = (db: Db) => db.$count(users);

const batchChecks: DbContractCheck[] = [
  {
    name: "a batch returns each statement's result in order",
    async run(db) {
      await addUser(db, "u1");
      const [inserted, rows] = await db.batch([
        addUser(db, "u2").returning({ id: users.id }),
        db.select().from(users),
      ]);
      same(inserted, [{ id: "u2" }], "inserted");
      same(rows.map((r) => r.id).sort(), ["u1", "u2"], "rows");
    },
  },
  {
    name: "a batch writes nothing when one statement fails",
    async run(db) {
      await addUser(db, "u1");
      await fails(() => runBatch(db, [addUser(db, "u2"), addUser(db, "u1")]), "duplicate id");
      same(await userCount(db), 1, "users");
    },
  },
];

const guardChecks: DbContractCheck[] = [
  {
    name: "a false guard rolls the batch back; a true one lets it run",
    async run(db) {
      await addUser(db, "u1");
      same(await runGuarded(db, [batchGuard(db, sql`1 = 0`), addUser(db, "u2")]), false, "false guard");
      same(await runGuarded(db, [batchGuard(db, sql`1 = 1`), addUser(db, "u3")]), true, "true guard");
      same(await userCount(db), 2, "users");
    },
  },
  {
    name: "a guard checks bound values",
    async run(db) {
      await addUser(db, "u1");
      const exists = (id: string) => sql`EXISTS (SELECT 1 FROM users WHERE id = ${id})`;
      same(await runGuarded(db, [batchGuardWith(db, exists("nobody")), addUser(db, "u2")]), false, "nobody");
      same(await runGuarded(db, [batchGuardWith(db, exists("u1")), addUser(db, "u3")]), true, "u1");
    },
  },
  {
    name: "a guarded write stops when the row changed since it was read",
    async run(db) {
      await addUser(db, "u1");
      await addPage(db, "p1");
      const seen = { status: "draft", updatedAt: NOW };
      const save = (next: string) =>
        db
          .update(pages)
          .set({ updatedAt: guardedUpdatedAt(seen, next) })
          .where(eq(pages.id, "p1"));
      same(await runGuarded(db, [save(LATER)]), true, "first save");
      same(await runGuarded(db, [save("2026-01-03T00:00:00.000Z")]), false, "second save");
      same((await db.select().from(pages))[0]?.updatedAt, LATER, "updatedAt");
    },
  },
  {
    name: "an error that is not a guard is thrown",
    async run(db) {
      await addUser(db, "u1");
      await fails(() => runGuarded(db, [addUser(db, "u1")]), "duplicate id");
    },
  },
];

const queryChecks: DbContractCheck[] = [
  {
    name: "a long id list matches with one bound value",
    async run(db) {
      const ids = Array.from({ length: 150 }, (_, i) => `c${i}`);
      // One statement: 150 single inserts take seconds on local D1.
      await db.run(sql`INSERT INTO categories (id) SELECT value FROM json_each(${JSON.stringify(ids)})`);
      same(await db.$count(categories, inIds(categories.id, ids.slice(0, 120))), 120, "count");
    },
  },
  {
    name: "raw rows come as objects, and get() of no row is undefined",
    async run(db) {
      await addUser(db, "u1");
      same(await db.all(sql`SELECT id, email FROM users`), [{ id: "u1", email: "u1@example.com" }], "all");
      same(await db.get(sql`SELECT id FROM users WHERE id = 'u1'`), { id: "u1" }, "get");
      same(await db.get(sql`SELECT id FROM users WHERE id = 'none'`), undefined, "get none");
      same(await db.select().from(users).where(eq(users.id, "none")).get(), undefined, "select get none");
    },
  },
  {
    name: "same-named columns of a join stay apart",
    async run(db) {
      await db.insert(categories).values([{ id: "parent" }, { id: "child", parentId: "parent" }]);
      const parent = alias(categories, "parent");
      const rows = await db
        .select({ child: categories.id, parent: parent.id })
        .from(categories)
        .innerJoin(parent, eq(categories.parentId, parent.id));
      same(rows, [{ child: "child", parent: "parent" }], "rows");
    },
  },
  {
    name: "relational queries work",
    async run(db) {
      await addUser(db, "u1");
      same((await db.query.users.findFirst({ where: eq(users.id, "u1") }))?.email, "u1@example.com", "email");
    },
  },
  {
    name: "JSON reads with json_each and ->>",
    async run(db) {
      const list = JSON.stringify([{ slug: "a" }, { slug: "b" }]);
      const rows = await db.all<{ slug: string }>(
        sql`SELECT value ->> 'slug' AS slug FROM json_each(${list})`,
      );
      same(
        rows.map((r) => r.slug),
        ["a", "b"],
        "slugs",
      );
    },
  },
];

const addEntry = (db: Db, id: string, locale: string, title: string, body: string) =>
  db.run(sql`INSERT INTO search_index (entity_type, entity_id, locale, title, body)
    VALUES ('post', ${id}, ${locale}, ${title}, ${body})`);
const search = (db: Db, term: string) =>
  db.all<{ id: string; snippet: string }>(sql`SELECT entity_id AS id,
    snippet(search_index, 4, '[', ']', '…', 8) AS snippet
    FROM search_index WHERE search_index MATCH ${term} ORDER BY bm25(search_index)`);

const searchChecks: DbContractCheck[] = [
  {
    name: "full-text search finds a left-to-right text and marks the match",
    async run(db) {
      await addEntry(db, "p1", "en", "Opening hours", "We open early on weekdays.");
      await addEntry(db, "p2", "en", "Menu", "Fresh bread every morning.");
      same(await search(db, "bread"), [{ id: "p2", snippet: "Fresh [bread] every morning." }], "hits");
    },
  },
  {
    name: "full-text search finds a right-to-left text",
    async run(db) {
      await addEntry(db, "p1", "fa", "ساعت کاری", "هر روز صبح نان تازه داریم.");
      same(
        (await search(db, "نان")).map((r) => r.id),
        ["p1"],
        "hits",
      );
    },
  },
  {
    name: "full-text search ranks a title match first",
    async run(db) {
      await addEntry(db, "p1", "en", "Notes", "A note about bread.");
      await addEntry(db, "p2", "en", "Bread", "Bread, bread and more bread.");
      same(
        (await search(db, "bread")).map((r) => r.id),
        ["p2", "p1"],
        "order",
      );
    },
  },
];

/** Every check of the `Db` contract. Run each on a fresh database. */
export const DB_CONTRACT: readonly DbContractCheck[] = [
  ...batchChecks,
  ...guardChecks,
  ...queryChecks,
  ...searchChecks,
];
