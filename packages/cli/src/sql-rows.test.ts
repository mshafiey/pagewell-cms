import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { insertStatement, literal } from "./sql-rows.js";

const HOSTILE = [
  "it's; DROP TABLE notes; --",
  `'); DELETE FROM notes; /* " \` [ $$`,
  "one\r\ntwo\n\ttab \\' \\n",
  "BEGIN TRANSACTION; COMMIT;",
  "«سلام» نیم\u200cفاصله 👩🏽‍🚀",
  "",
];

describe("insertStatement", () => {
  it.each(HOSTILE)("keeps the text %j as it is and puts none of it in the SQL", (text) => {
    const row = { id: text, title: null, size: -3 };
    const statement = insertStatement("notes", row);
    expect(statement).toMatch(
      /^INSERT INTO "notes" \("id", "title", "size"\) VALUES \(CAST\(x'[0-9a-f]*' AS TEXT\), NULL, -3\)$/,
    );
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT, size INTEGER)");
    db.exec(statement);
    expect({ ...db.prepare("SELECT * FROM notes").get() }).toEqual(row);
  });

  it("refuses a value that SQL cannot hold", () => {
    expect(() => literal(Number.NaN)).toThrow(TypeError);
  });
});
