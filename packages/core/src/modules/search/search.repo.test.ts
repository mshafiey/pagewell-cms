import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { runBatch } from "../../db/db.js";
import { createTestDeps } from "../../testing/index.js";
import { type IndexEntry, replaceIndex, replaceIndexStatements } from "./search.repo.js";

const entry = (type: IndexEntry["type"], i: number, title = "Old"): IndexEntry => ({
  type,
  id: `${type}-${i}`,
  rows: [{ locale: "en", title, body: "text" }],
});

const setUp = async () => {
  const { deps, queries } = await createTestDeps();
  const { db } = deps;
  return { db, queries };
};

describe("replaceIndexStatements", () => {
  it("replaces many entities with two deletes per type, not some per entity", async () => {
    const { db, queries } = await setUp();
    const all = (title: string) => [
      ...Array.from({ length: 95 }, (_, i) => entry("post", i, title)),
      entry("page", 0, title),
    ];
    await runBatch(db, replaceIndexStatements(db, all("Old")));

    queries.length = 0;
    await runBatch(db, replaceIndexStatements(db, all("New")));
    expect(queries.filter((q) => q.startsWith("delete"))).toHaveLength(4);

    const titles = await db.all<{ title: string; n: number }>(
      sql`SELECT title, count(*) AS n FROM search_index GROUP BY title`,
    );
    expect(titles).toEqual([{ title: "New", n: 96 }]);
  });

  it("knows the row of each entity after the newest rows were removed and others took their place", async () => {
    const { db } = await setUp();
    await runBatch(db, replaceIndexStatements(db, [entry("post", 1), entry("post", 2)]));
    await replaceIndex(db, { type: "post", id: "post-2", rows: [] });
    await replaceIndex(db, entry("post", 3));
    await replaceIndex(db, entry("post", 1, "New"));
    const rows = await db.all(sql`SELECT entity_id, title FROM search_index ORDER BY entity_id`);
    expect(rows).toEqual([
      { entity_id: "post-1", title: "New" },
      { entity_id: "post-3", title: "Old" },
    ]);
  });

  it("never removes the row of another entity, also when a note is wrong", async () => {
    const { db } = await setUp();
    await replaceIndex(db, entry("post", 1));
    await db.run(sql`INSERT INTO search_rows (id, entity_type, entity_id)
      SELECT rowid, 'post', 'post-9' FROM search_index`);
    await replaceIndex(db, { type: "post", id: "post-9", rows: [] });
    expect(await db.all(sql`SELECT entity_id FROM search_index`)).toEqual([{ entity_id: "post-1" }]);
  });
});

describe("a site from before search_rows", () => {
  /** A save as the code before `search_rows` made it. */
  const oldSave = async (db: Awaited<ReturnType<typeof setUp>>["db"], id: string, title: string) => {
    await db.run(sql`DELETE FROM search_index WHERE entity_id = ${id}`);
    await db.run(sql`INSERT INTO search_index (entity_type, entity_id, locale, title, body)
      VALUES ('post', ${id}, 'en', ${title}, 'text')`);
  };

  it("keeps one row per post, also when the old code still saved after the migration", async () => {
    const { db } = await setUp();
    await oldSave(db, "post-1", "Old");
    await oldSave(db, "post-2", "Old");
    await oldSave(db, "post-1", "Newer");
    await replaceIndex(db, entry("post", 1, "New"));
    const rows = await db.all(sql`SELECT entity_id, title FROM search_index ORDER BY entity_id`);
    expect(rows).toEqual([
      { entity_id: "post-1", title: "New" },
      { entity_id: "post-2", title: "Old" },
    ]);
  });

  it("finds a row the old code added after the first note", async () => {
    const { db } = await setUp();
    await replaceIndex(db, entry("post", 2));
    await oldSave(db, "post-1", "Old");
    await replaceIndex(db, entry("post", 1, "New"));
    expect(await db.all(sql`SELECT title FROM search_index WHERE entity_id = 'post-1'`)).toEqual([
      { title: "New" },
    ]);
  });
});
