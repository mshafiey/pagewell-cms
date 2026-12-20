import type { Db } from "../db/db.js";
import { type Migration, migrate, splitStatements } from "../db/migrate.js";
import type { Clock } from "../ports/clock.js";
import type { PluginRegistry } from "./installed.js";

const MIGRATION_ID = /^\d{4}_[a-z0-9_]{1,60}$/;
const NAME = String.raw`([\x60"[]?[\w.]+[\x60"\]]?)`;
// Where a statement names an object it creates, changes, writes to or points at.
const NAMED = [
  String.raw`\b(?:CREATE|ALTER|DROP)\s+(?:UNIQUE\s+|TEMP(?:ORARY)?\s+)?(?:TABLE|INDEX|TRIGGER|VIEW)\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?${NAME}`,
  String.raw`\bON\s+${NAME}\s*(?:\(|FOR\b|BEGIN\b|WHEN\b)`,
  String.raw`\bRENAME\s+TO\s+${NAME}`,
  String.raw`\bINTO\s+${NAME}`,
  String.raw`\bDELETE\s+FROM\s+${NAME}`,
  String.raw`(?:^|;|\bBEGIN)\s*UPDATE\s+(?:OR\s+\w+\s+)?${NAME}`,
  String.raw`\bREFERENCES\s+${NAME}`,
].map((source) => new RegExp(source, "gi"));
const FORBIDDEN = /^\s*(?:PRAGMA|ATTACH|DETACH|VACUUM)\b/i;

const unquote = (name: string) => name.replace(/^[`"[]|[`"\]]$/g, "");
const namesIn = (statement: string) =>
  NAMED.flatMap((pattern) => [...statement.matchAll(pattern)].map((m) => unquote(m[1] ?? "").toLowerCase()));

function checkStatement(id: string, migrationId: string, prefix: string, statement: string): void {
  if (FORBIDDEN.test(statement))
    throw new Error(`Plugin ${id}: migration ${migrationId} runs a refused statement`);
  const other = namesIn(statement).find((name) => !name.startsWith(prefix));
  if (other !== undefined) {
    throw new Error(`Plugin ${id}: migration ${migrationId} touches "${other}", not a ${prefix}* name`);
  }
}

/**
 * A plugin's migrations may only touch its own objects (`<prefix>_*`), so they can never change a core
 * table or another plugin's. A simple scan, to catch mistakes at start; plugins run with full trust.
 */
export function checkPluginMigrations(id: string, migrations: readonly Migration[]): void {
  const prefix = `${id.replaceAll("-", "_")}_`;
  const ids = new Set<string>();
  for (const m of migrations) {
    if (!MIGRATION_ID.test(m.id) || ids.has(m.id)) {
      throw new Error(`Plugin ${id}: invalid or repeated migration id ${m.id}`);
    }
    ids.add(m.id);
    for (const statement of splitStatements(m.sql)) checkStatement(id, m.id, prefix, statement);
  }
}

/**
 * Applies the plugins' pending migrations, plugin by plugin in config order, each in its own scope
 * of `pw_migrations`. Run after the core migrations. Returns the applied ids per plugin.
 */
export async function migratePlugins(
  db: Db,
  registry: PluginRegistry,
  options: { clock?: Clock } = {},
): Promise<Record<string, string[]>> {
  const applied: Record<string, string[]> = {};
  for (const plugin of registry) {
    if (plugin.migrations.length === 0) continue;
    applied[plugin.id] = await migrate(db, plugin.migrations, { scope: plugin.id, ...options });
  }
  return applied;
}
