import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { fixedClock } from "../ports/clock.js";
import { createTestDb } from "../testing/index.js";
import type { Db } from "./db.js";
import {
  type Migration,
  migrate,
  migrationChecksum,
  migrationScript,
  pendingMigrations,
  splitStatements,
} from "./migrate.js";
import { coreMigrations } from "./migrations.gen.js";

const BREAK = "\n--> statement-breakpoint\n";
const first: Migration = {
  id: "0001_notes",
  sql: `CREATE TABLE demo_notes (id TEXT PRIMARY KEY)${BREAK}CREATE INDEX demo_notes_id ON demo_notes (id)`,
};
const second: Migration = { id: "0002_tags", sql: "CREATE TABLE demo_tags (id TEXT PRIMARY KEY)" };
let db: Db;

const tableExists = async (name: string) =>
  (await db.all(sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ${name}`)).length === 1;
const logged = (scope: string) =>
  db.all<{ id: string; applied_at: string }>(
    sql`SELECT id, applied_at FROM pw_migrations WHERE scope = ${scope} ORDER BY id`,
  );

beforeEach(async () => {
  db = await createTestDb();
});

describe("migrate", () => {
  it("applies pending migrations in id order and logs each one", async () => {
    const clock = fixedClock("2026-03-01T00:00:00.000Z");
    expect(await migrate(db, [second, first], { scope: "demo", clock })).toEqual(["0001_notes", "0002_tags"]);
    expect(await tableExists("demo_tags")).toBe(true);
    expect(await logged("demo")).toEqual([
      { id: "0001_notes", applied_at: "2026-03-01T00:00:00.000Z" },
      { id: "0002_tags", applied_at: "2026-03-01T00:00:00.000Z" },
    ]);
  });

  it("does nothing the second time", async () => {
    await migrate(db, [first], { scope: "demo" });
    expect(await migrate(db, [first], { scope: "demo" })).toEqual([]);
    expect(await migrate(db, coreMigrations)).toEqual([]);
  });

  it("keeps each scope's log apart", async () => {
    await migrate(db, [first], { scope: "demo" });
    expect((await logged("core")).map((r) => r.id)).toEqual(coreMigrations.map((m) => m.id));
    expect((await logged("demo")).map((r) => r.id)).toEqual(["0001_notes"]);
  });

  it("applies nothing of a migration that fails part way", async () => {
    const broken: Migration = { id: "0003_broken", sql: `CREATE TABLE demo_x (id TEXT)${BREAK}NOT SQL` };
    await expect(migrate(db, [broken], { scope: "demo" })).rejects.toThrow();
    expect(await tableExists("demo_x")).toBe(false);
    expect(await logged("demo")).toEqual([]);
  });

  it("stops when an applied migration has changed", async () => {
    await migrate(db, [first], { scope: "demo" });
    const edited = { ...first, sql: `${first.sql}${BREAK}CREATE TABLE demo_y (id TEXT)` };
    await expect(migrate(db, [edited, second], { scope: "demo" })).rejects.toThrow(
      "changed after it was applied",
    );
    expect(await tableExists("demo_tags")).toBe(false);
  });

  it("stops when the database has a migration this version does not know", async () => {
    await migrate(db, [first, second], { scope: "demo" });
    await expect(migrate(db, [first], { scope: "demo" })).rejects.toThrow("does not know");
  });
});

describe("splitStatements", () => {
  it("splits on breakpoints and drops chunks that hold only comments", () => {
    expect(splitStatements(`-- intro${BREAK}SELECT 1;${BREAK}-- note\nSELECT 2;${BREAK}  `)).toEqual([
      "SELECT 1;",
      "-- note\nSELECT 2;",
    ]);
  });
});

describe("migrationChecksum", () => {
  it("is the SHA-256 of the text in hex", async () => {
    expect(await migrationChecksum("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("pendingMigrations", () => {
  it("lists what migrate would apply, and nothing after it ran", async () => {
    expect(await pendingMigrations(db, [second, first], "demo")).toEqual(["0001_notes", "0002_tags"]);
    await migrate(db, [first], { scope: "demo" });
    expect(await pendingMigrations(db, [second, first], "demo")).toEqual(["0002_tags"]);
    expect(await tableExists("demo_tags")).toBe(false);
  });

  it("stops when an applied migration changed", async () => {
    await migrate(db, [first], { scope: "demo" });
    await expect(pendingMigrations(db, [{ ...first, sql: "SELECT 1" }], "demo")).rejects.toThrow(/changed/);
  });
});

describe("migrationScript", () => {
  it("applies a migration from a plain script and records it, so migrate skips it", async () => {
    const script = await migrationScript(first, "demo", "2026-03-01T00:00:00.000Z");
    for (const statement of script.split(";\n").filter((s) => s.trim())) await db.run(sql.raw(statement));
    expect(await tableExists("demo_notes")).toBe(true);
    expect(await pendingMigrations(db, [first], "demo")).toEqual([]);
    expect(await migrate(db, [first], { scope: "demo" })).toEqual([]);
  });

  it("keeps a comment at the end of a statement away from the next one", async () => {
    const noted = {
      id: "0004_noted",
      sql: `CREATE TABLE demo_z (id TEXT) -- a note${BREAK}SELECT 1; -- end`,
    };
    expect(await migrationScript(noted, "demo")).toContain("-- a note\n;\nSELECT 1; -- end\n;\nINSERT");
  });

  it("quotes the values it writes", async () => {
    expect(await migrationScript(first, "o'brien", "now")).toContain("VALUES ('o''brien', '0001_notes'");
  });
});
