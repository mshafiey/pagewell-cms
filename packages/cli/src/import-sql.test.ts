import { DatabaseSync } from "node:sqlite";
import { auditLog, tags } from "@pagewell/core/db";
import { createTestDeps } from "@pagewell/core/testing";
import { describe, expect, it } from "vitest";
import { importStatements, rowStatements } from "./import-sql.js";

/** Runs the statements of one row on a new table and reads the row back. */
function roundTrip(row: Record<string, string | number | null>) {
  const statements = rowStatements("notes", ["id"], row);
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT, body TEXT NOT NULL, size INTEGER)");
  db.exec(`${statements.join(";\n")};\n`);
  return {
    statements,
    rows: db
      .prepare("SELECT * FROM notes")
      .all()
      .map((r) => ({ ...r })),
  };
}

const HOSTILE = [
  "it's; DROP TABLE notes; --",
  `'); DELETE FROM notes; /* " \` [ $$`,
  "one\r\ntwo\n\ttab \\' \\n",
  "BEGIN TRANSACTION; COMMIT;",
  "«سلام» نیم\u200cفاصله 👩🏽‍🚀",
  "",
];

describe("rowStatements", () => {
  it.each(HOSTILE)("keeps the text %j as it is and puts none of it in the SQL", (text) => {
    const row = { id: text, title: null, body: text, size: -3 };
    const { statements, rows } = roundTrip(row);
    expect(rows).toEqual([row]);
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(
      /^INSERT INTO "notes" \("id", "title", "body", "size"\) VALUES \([\w', ()]*-3\)$/,
    );
  });

  it("writes a long text in parts below D1's limit, never cut inside a character", () => {
    // The first byte moves every later character, so the cuts fall at all four places of an emoji.
    for (const start of ["", "a", "ab", "abc"]) {
      const row = { id: "1", title: "t".repeat(44_000), body: start + "🌿".repeat(40_000), size: 1 };
      const { statements, rows } = roundTrip(row);
      expect(rows).toEqual([row]);
      expect(statements.length).toBeGreaterThan(4);
      expect(Math.max(...statements.map((s) => Buffer.byteLength(s)))).toBeLessThan(100_000);
      for (const [, hex] of statements.join().matchAll(/x'([0-9a-f]*)'/g))
        expect(Buffer.from(hex as string, "hex").toString()).not.toContain("\uFFFD");
    }
  });

  it("refuses a row that D1 cannot hold", () => {
    const row = { id: "1", title: null, body: "x".repeat(2_000_001), size: 1 };
    expect(() => rowStatements("notes", ["id"], row)).toThrow(/One row of notes is larger than 2 MB/);
  });
});

describe("importStatements", () => {
  it("starts with a statement that stops on a site with content, and ends with the audit row", async () => {
    const { deps } = await createTestDeps();
    const id = "01JD0000000000000000000001";
    await deps.db.insert(auditLog).values({
      ...{ id, actorType: "system", action: "site.import", targetType: "site" },
      ...{ requestId: "test", createdAt: "2026-01-02T00:00:00.000Z" },
    });
    const { statements, auditId } = await importStatements(deps.db);
    expect(auditId).toBe(id);
    expect(statements.at(-1)).toMatch(/^INSERT INTO "audit_log"/);
    const [guard] = statements as [string];
    await deps.db.run(guard);
    await deps.db.insert(tags).values({ id });
    await expect(deps.db.run(guard)).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/malformed JSON/) },
    });
  });
});
