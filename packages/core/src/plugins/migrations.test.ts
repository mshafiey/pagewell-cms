import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { splitStatements } from "../db/migrate.js";
import { coreMigrations } from "../db/migrations.gen.js";
import { createTestDb } from "../testing/index.js";
import { checkPluginMigrations, hasSecondStatement, migratePlugins } from "./migrations.js";
import { withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

const own = `CREATE TABLE \`shop_orders\` (\`id\` text PRIMARY KEY NOT NULL, \`note\` text);
--> statement-breakpoint
CREATE INDEX shop_orders_note ON shop_orders (note);
--> statement-breakpoint
CREATE TRIGGER shop_orders_t AFTER INSERT ON shop_orders FOR EACH ROW BEGIN UPDATE shop_orders SET note = 'x' WHERE id = NEW.id; END;`;

describe("checkPluginMigrations", () => {
  it("accepts statements that touch only the plugin's own names", () => {
    expect(() => checkPluginMigrations("shop", [{ id: "0001_init", sql: own }])).not.toThrow();
  });

  it.each([
    "CREATE TABLE users_extra (id text)",
    "ALTER TABLE posts ADD COLUMN x text",
    "DROP TABLE IF EXISTS settings",
    "INSERT INTO audit_log (id) VALUES ('x')",
    "UPDATE users SET role = 'owner'",
    "DELETE FROM sessions",
    "CREATE INDEX shop_x ON posts (id)",
    "CREATE TABLE shop_a (id text REFERENCES users(id))",
    "ALTER TABLE shop_a RENAME TO posts2",
    "CREATE TABLE main.users2 (id text)",
    "PRAGMA foreign_keys = OFF",
    // Bypasses of a scan that reads only the start or trusts comments and strings.
    "-- note\nDROP TABLE users",
    "/* shop_ */ DELETE FROM users",
    "CREATE TABLE shop_a (id text); DROP TABLE users",
    "INSERT INTO shop_a VALUES ('--'); DELETE FROM users",
    "WITH x AS (SELECT 1) UPDATE users SET role = 'owner'",
    "WITH x AS (SELECT 1) DELETE FROM sessions",
    "CREATE VIRTUAL TABLE users_fts USING fts5(body)",
    "CREATE TRIGGER shop_t AFTER INSERT ON shop_a BEGIN DELETE FROM users; END",
    "CREATE VIEW shop_v AS SELECT * FROM users",
    "INSERT INTO shop_a SELECT id FROM shop_b, users",
    "INSERT INTO shop_a SELECT id FROM shop_b JOIN sessions ON 1",
    "INSERT INTO shop_a SELECT id FROM shop_b JOIN shop_c JOIN users",
    "INSERT INTO shop_a SELECT id FROM (users)",
    "UPDATE shop_a SET x = (SELECT y FROM pragma_table_info('users'))",
    "CREATE TABLE shop_a (id text); pragma writable_schema = 1",
    "ATTACH DATABASE 'x.db' AS shop_x",
    "SELECT load_extension('x')",
    "VACUUM INTO 'copy.db'",
    "BEGIN; DELETE FROM shop_a; COMMIT",
    'UPDATE "users" SET role = 1',
  ])("refuses %s", (statement) => {
    expect(() => checkPluginMigrations("shop", [{ id: "0001_x", sql: statement }])).toThrow(/Plugin shop/);
  });

  it.each([
    "INSERT INTO shop_a (id) VALUES ('DROP TABLE users; -- x') ON CONFLICT (id) DO UPDATE SET id = 'y'",
    "CREATE TABLE shop_b (id text REFERENCES shop_a(id) ON UPDATE CASCADE ON DELETE SET NULL)",
    "INSERT INTO shop_a SELECT id FROM shop_b s JOIN shop_c AS c ON s.id = c.id WHERE 1",
    "CREATE TRIGGER shop_t BEFORE UPDATE OF id ON shop_a BEGIN SELECT 1 FROM (SELECT 1); END",
  ])("accepts own-prefix SQL with keywords in a name's place: %s", (statement) => {
    expect(() => checkPluginMigrations("shop", [{ id: "0001_x", sql: statement }])).not.toThrow();
  });

  it.each([
    "CREATE TABLE shop_a (id text); CREATE INDEX shop_i ON shop_a (id)",
    "CREATE TABLE shop_a (id text); /* why */ -- and\nCREATE INDEX shop_i ON shop_a (id);",
    "CREATE TRIGGER shop_t AFTER INSERT ON shop_a BEGIN SELECT CASE 1 WHEN 1 THEN 2 END; END; DELETE FROM shop_a",
  ])("refuses a second statement without a breakpoint, and names the line to add: %s", (statement) => {
    expect(() => checkPluginMigrations("shop", [{ id: "0001_x", sql: statement }])).toThrow(
      'Plugin shop: migration 0001_x has two statements in a row: put a line "--> statement-breakpoint" between them',
    );
  });

  it.each([
    "CREATE TABLE shop_a (id text); -- the end; really\n",
    "INSERT INTO shop_a (id) VALUES ('a; b'); /* one; two */ ;",
    "CREATE TRIGGER shop_t AFTER INSERT ON shop_a BEGIN SELECT CASE 1 WHEN 1 THEN 2 END; DELETE FROM shop_a; END;",
  ])("takes a semicolon that starts no second statement: %s", (statement) => {
    expect(() => checkPluginMigrations("shop", [{ id: "0001_x", sql: statement }])).not.toThrow();
  });

  it("core's own migrations keep the same rule", () => {
    const chunks = coreMigrations.flatMap((m) => splitStatements(m.sql));
    expect(chunks.length).toBeGreaterThan(coreMigrations.length);
    expect(chunks.filter(hasSecondStatement)).toEqual([]);
  });

  it("refuses a bad or repeated migration id", () => {
    expect(() => checkPluginMigrations("shop", [{ id: "init", sql: own }])).toThrow(/migration id/);
    const twice = [
      { id: "0001_a", sql: own },
      { id: "0001_a", sql: own },
    ];
    expect(() => checkPluginMigrations("shop", twice)).toThrow(/migration id/);
  });

  it("uses the id with dashes as underscores", () => {
    const sqlText = "CREATE TABLE my_shop_orders (id text)";
    expect(() => checkPluginMigrations("my-shop", [{ id: "0001_a", sql: sqlText }])).not.toThrow();
  });
});

describe("migratePlugins", () => {
  it("applies each plugin's migrations once, in its own scope", async () => {
    const plugin = { ...withSetup("shop", () => {}), migrations: [{ id: "0001_init", sql: own }] };
    const registry = createPluginRegistry([plugin, withSetup("bare", () => {})]);
    const db = await createTestDb();
    expect(await migratePlugins(db, registry)).toEqual({ shop: ["0001_init"] });
    expect(await migratePlugins(db, registry)).toEqual({ shop: [] });
    const rows = await db.all<{ scope: string }>(sql`SELECT scope FROM pw_migrations WHERE scope = 'shop'`);
    expect(rows).toHaveLength(1);
  });

  it("checks the migrations itself, also for a registry not built by createPluginRegistry", async () => {
    const good = createPluginRegistry([withSetup("shop", () => {})]);
    const forged = [{ ...good[0], migrations: [{ id: "0001_a", sql: "DROP TABLE posts" }] }] as typeof good;
    await expect(migratePlugins(await createTestDb(), forged)).rejects.toThrow(/touches "posts"/);
  });

  it("fails the start for a plugin whose migrations touch other names", () => {
    const bad = { ...withSetup("bad", () => {}), migrations: [{ id: "0001_a", sql: "DROP TABLE posts" }] };
    expect(() => createPluginRegistry([bad])).toThrow(/touches "posts"/);
  });
});
