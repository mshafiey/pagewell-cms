import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { runBatch } from "../../db/db.js";
import { createTestDeps } from "../../testing/index.js";
import { type IndexEntry, replaceIndexStatements } from "./search.repo.js";

const entry = (type: IndexEntry["type"], i: number, title = "Old"): IndexEntry => ({
  type,
  id: `${type}-${i}`,
  rows: [{ locale: "en", title, body: "text" }],
});

describe("replaceIndexStatements", () => {
  it("replaces many entities with one delete per type and id chunk, not one per entity", async () => {
    const { deps } = await createTestDeps();
    const all = (title: string) => [
      ...Array.from({ length: 95 }, (_, i) => entry("post", i, title)),
      entry("page", 0, title),
    ];
    await runBatch(deps.db, replaceIndexStatements(deps.db, all("Old")));

    const statements = replaceIndexStatements(deps.db, all("New"));
    // Posts in two chunks (90 + 5 ids, under 100 bound values), the page in one.
    expect(statements.filter((s) => s.toSQL().sql.startsWith("delete"))).toHaveLength(3);
    await runBatch(deps.db, statements);

    const titles = await deps.db.all<{ title: string; n: number }>(
      sql`SELECT title, count(*) AS n FROM search_index GROUP BY title`,
    );
    expect(titles).toEqual([{ title: "New", n: 96 }]);
  });
});
