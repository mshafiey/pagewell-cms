import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { runBatch } from "../../db/db.js";
import { coreMigrations } from "../../db/migrations.gen.js";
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
  /** Rows of the search table, and the noted rows that fit one of them. */
  const counts = async () => {
    const [row] = await db.all<{ rows: number; noted: number }>(sql`SELECT
      (SELECT count(*) FROM search_index) AS rows,
      (SELECT count(*) FROM search_rows r JOIN search_index s ON s.rowid = r.id
        WHERE s.entity_type = r.entity_type AND s.entity_id = r.entity_id) AS noted`);
    return row;
  };
  return { db, queries, counts };
};

describe("replaceIndexStatements", () => {
  it("replaces many entities with two deletes per type, not some per entity", async () => {
    const { db, queries, counts } = await setUp();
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
    expect(await counts()).toEqual({ rows: 96, noted: 96 });
  });

  it("knows the row of each entity after the newest rows were removed and others took their place", async () => {
    const { db, counts } = await setUp();
    await runBatch(db, replaceIndexStatements(db, [entry("post", 1), entry("post", 2)]));
    await replaceIndex(db, { type: "post", id: "post-2", rows: [] });
    await replaceIndex(db, entry("post", 3));
    await replaceIndex(db, entry("post", 1, "New"));
    const rows = await db.all(sql`SELECT entity_id, title FROM search_index ORDER BY entity_id`);
    expect(rows).toEqual([
      { entity_id: "post-1", title: "New" },
      { entity_id: "post-3", title: "Old" },
    ]);
    expect(await counts()).toEqual({ rows: 2, noted: 2 });
  });

  it("never removes the row of another entity, also when a note is wrong", async () => {
    const { db } = await setUp();
    await replaceIndex(db, entry("post", 1));
    await db.run(sql`UPDATE search_rows SET entity_id = 'post-9'`);
    await replaceIndex(db, { type: "post", id: "post-9", rows: [] });
    expect(await db.all(sql`SELECT entity_id FROM search_index`)).toEqual([{ entity_id: "post-1" }]);
  });
});

describe("the migration that adds search_rows", () => {
  it("notes the search rows a site has already", async () => {
    const { db, counts } = await setUp();
    await runBatch(db, replaceIndexStatements(db, [entry("post", 1), entry("page", 1), entry("item", 1)]));
    await db.run(sql`DELETE FROM search_rows`);
    const source = coreMigrations.find((m) => m.id === "0010_search_rows")?.sql ?? "";
    await db.run(sql.raw(source.slice(source.indexOf("INSERT INTO `search_rows`"))));
    expect(await counts()).toEqual({ rows: 3, noted: 3 });
  });
});
