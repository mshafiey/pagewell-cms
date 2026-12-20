import { is, sql } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { auditLog, contentTypes, loginLinks, roles, siteVersion, users } from "../db/index.js";
import * as schema from "../db/schema/index.js";
import { createTestDb } from "./index.js";

const NOW = "2026-01-01T00:00:00.000Z";
const tables = Object.values(schema).filter((v) => is(v, SQLiteTable));

type ColumnInfo = { name: string; notnull: number; pk: number };

describe("createTestDb", () => {
  it("creates every core table, the search table and the migration log", async () => {
    const db = await createTestDb();
    const rows = await db.all<{ name: string }>(sql`SELECT name FROM sqlite_master WHERE type = 'table'`);
    const names = new Set(rows.map((r) => r.name));
    expect(tables).toHaveLength(46);
    for (const table of tables) expect(names).toContain(getTableConfig(table).name);
    expect(names).toContain("search_index");
    expect(names).toContain("pw_migrations");
  });

  it("matches the Drizzle schema: columns, not-null, primary keys and indexes", async () => {
    const db = await createTestDb();
    for (const table of tables) {
      const config = getTableConfig(table);
      const info = await db.all<ColumnInfo>(
        sql`SELECT name, "notnull", pk FROM pragma_table_info(${config.name})`,
      );
      const actual = info.map((c) => ({ name: c.name, notNull: c.notnull === 1 || c.pk > 0 }));
      const expected = config.columns.map((c) => ({ name: c.name, notNull: c.notNull || c.primary }));
      expect(actual, config.name).toEqual(expected);
      const indexes = await db.all<{ name: string }>(sql`SELECT name FROM pragma_index_list(${config.name})`);
      const indexNames = indexes.map((i) => i.name);
      for (const index of config.indexes) expect(indexNames, config.name).toContain(index.config.name);
    }
  });

  it("holds the built-in content types, roles and the site version row", async () => {
    const db = await createTestDb();
    expect((await db.select().from(contentTypes)).map((c) => c.id).sort()).toEqual(["page", "post"]);
    expect((await db.select().from(roles)).map((r) => r.id).sort()).toEqual([
      "admin",
      "ai_assistant",
      "author",
      "editor",
      "owner",
    ]);
    expect(await db.select().from(siteVersion)).toEqual([{ id: 1, version: 1, bumpedAt: null }]);
  });

  it("enforces foreign keys", async () => {
    const db = await createTestDb();
    await expect(
      db.run(sql`INSERT INTO user_roles (user_id, role_id) VALUES ('nobody', 'owner')`),
    ).rejects.toThrow();
  });

  it("rejects an email that is not lowercased", async () => {
    const db = await createTestDb();
    const insert = db
      .insert(users)
      .values({ id: "u1", username: "u1", email: "A@example.com", displayName: "A", createdAt: NOW });
    await expect(insert).rejects.toThrow();
  });

  it("lets many users go without an email but never shares a username", async () => {
    const db = await createTestDb();
    const user = (id: string, username: string) => ({ id, username, displayName: id, createdAt: NOW });
    await db.insert(users).values([user("u1", "one"), user("u2", "two")]);
    await expect(db.insert(users).values(user("u3", "one"))).rejects.toThrow();
    await expect(db.insert(users).values(user("u4", "Four"))).rejects.toThrow();
  });

  it("allows a login link without a user only for the setup link", async () => {
    const db = await createTestDb();
    const link = (id: string, purpose: "setup" | "login") => ({
      id,
      purpose,
      tokenHash: id,
      createdAt: NOW,
      expiresAt: NOW,
    });
    await db.insert(loginLinks).values(link("l1", "setup"));
    await expect(db.insert(loginLinks).values(link("l2", "login"))).rejects.toThrow();
  });

  it("keeps the audit log append-only", async () => {
    const db = await createTestDb();
    const recent = new Date().toISOString();
    await db
      .insert(auditLog)
      .values({ id: "a1", actorType: "system", action: "site.setup", createdAt: recent });
    await expect(db.update(auditLog).set({ action: "x" })).rejects.toThrow();
    await expect(db.delete(auditLog)).rejects.toThrow();
    expect(await db.$count(auditLog)).toBe(1);
  });

  it("lets a job delete audit rows older than one year", async () => {
    const db = await createTestDb();
    await db
      .insert(auditLog)
      .values({ id: "a1", actorType: "system", action: "site.setup", createdAt: "2000-01-01T00:00:00.000Z" });
    await db.delete(auditLog);
    expect(await db.$count(auditLog)).toBe(0);
  });
});

describe("createTestDb with onQuery", () => {
  it("reports each statement after the migrations, batch parts included", async () => {
    const seen: string[] = [];
    const db = await createTestDb({ onQuery: (q) => seen.push(q) });
    expect(seen).toHaveLength(0);
    await db.batch([db.select().from(users), db.select().from(roles)]);
    expect(seen).toHaveLength(2);
  });
});
