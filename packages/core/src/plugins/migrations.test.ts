import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createTestDb } from "../testing/index.js";
import { checkPluginMigrations, migratePlugins } from "./migrations.js";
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
  ])("refuses %s", (statement) => {
    expect(() => checkPluginMigrations("shop", [{ id: "0001_x", sql: statement }])).toThrow(/Plugin shop/);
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

  it("fails the start for a plugin whose migrations touch other names", () => {
    const bad = { ...withSetup("bad", () => {}), migrations: [{ id: "0001_a", sql: "DROP TABLE posts" }] };
    expect(() => createPluginRegistry([bad])).toThrow(/touches "posts"/);
  });
});
