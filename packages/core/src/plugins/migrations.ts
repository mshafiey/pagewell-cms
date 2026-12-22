import type { Db } from "../db/db.js";
import { BREAKPOINT, type Migration, migrate, splitStatements } from "../db/migrate.js";
import type { Clock } from "../ports/clock.js";
import type { PluginRegistry } from "./installed.js";

const MIGRATION_ID = /^\d{4}_[a-z0-9_]{1,60}$/;
// One token at a time, left to right as SQLite reads them: a string, a comment or a quoted name.
const TOKENS = /'(?:[^']|'')*'?|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"]|"")*"?|`[^`]*`?|\[[^\]]*\]?/g;
const NAME = String.raw`(\x60[^\x60]+\x60|"[^"]+"|\[[^\]]+\]|[\w.$]+)`;
const LIST = String.raw`${NAME}(?:\s+(?:AS\s+)?(?!JOIN\b)\w+)?`;
// Where a statement names an object it creates, changes, writes to, reads from or points at.
const NAMED = [
  String.raw`\b(?:CREATE|ALTER|DROP)\s+(?:(?:UNIQUE|TEMP|TEMPORARY|VIRTUAL)\s+)?(?:TABLE|INDEX|TRIGGER|VIEW)\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?${NAME}`,
  String.raw`\bON\s+${NAME}\s*(?:\(|FOR\b|BEGIN\b|WHEN\b)`,
  String.raw`\bRENAME\s+TO\s+${NAME}`,
  String.raw`\bINTO\s+${NAME}`,
  String.raw`\bUPDATE\s+(?:OR\s+\w+\s+)?${NAME}`,
  String.raw`\bREFERENCES\s+${NAME}`,
].map((source) => new RegExp(source, "gi"));
// `FROM a, b x JOIN c`: every table of the list.
const SOURCES = new RegExp(String.raw`\b(?:FROM|JOIN)[\s(]+(${LIST}(?:\s*,[\s(]*${LIST})*)`, "gi");
// Words in a name's place that name no table (`AFTER UPDATE ON`, `ON UPDATE CASCADE`, `FROM (SELECT`).
const KEYWORDS = new Set([
  "on",
  "of",
  "set",
  "cascade",
  "restrict",
  "no",
  "conflict",
  "select",
  "values",
  "with",
]);
// Only schema changes and writes; a trigger body ends with `END`.
const ALLOWED_START = /^\s*(?:CREATE|ALTER|DROP|INSERT|REPLACE|UPDATE|DELETE|WITH|SELECT|END)\b/i;
const FORBIDDEN = /\b(?:PRAGMA|ATTACH|DETACH|VACUUM|load_extension)\b/i;

/** The statement with strings emptied and comments removed, so neither can hide or fake a name. */
const clean = (statement: string) =>
  statement.replace(TOKENS, (t) =>
    t.startsWith("'") ? "''" : t.startsWith("-") || t.startsWith("/") ? " " : t,
  );
const unquote = (name: string) => name.replace(/^[`"[]|[`"\]]$/g, "").toLowerCase();
const isKeyword = (raw: string) => /^\w+$/.test(raw) && KEYWORDS.has(raw.toLowerCase());

function namesIn(sql: string): string[] {
  const named = NAMED.flatMap((pattern) => [...sql.matchAll(pattern)].map((m) => m[1] ?? ""));
  const read = [...sql.matchAll(SOURCES)].flatMap((m) =>
    (m[1] ?? "").split(",").map((part) => part.replace(/^[\s(]+/, "").split(/\s+/)[0] ?? ""),
  );
  return [...named, ...read].filter((raw) => !isKeyword(raw)).map(unquote);
}

function checkStatement(id: string, migrationId: string, prefix: string, statement: string): void {
  const sql = clean(statement);
  const parts = sql.split(";").filter((part) => part.trim() !== "");
  if (FORBIDDEN.test(sql) || !parts.every((part) => ALLOWED_START.test(part))) {
    throw new Error(`Plugin ${id}: migration ${migrationId} runs a refused statement`);
  }
  const other = namesIn(sql).find((name) => !name.startsWith(prefix) || name.includes("."));
  if (other !== undefined) {
    throw new Error(`Plugin ${id}: migration ${migrationId} touches "${other}", not a ${prefix}* name`);
  }
}

/** The body of a trigger is part of its statement; it ends with the first `END` after a semicolon. */
const TRIGGER = /^\s*CREATE\s+(?:TEMP(?:ORARY)?\s+)?TRIGGER\b[\s\S]*?;\s*END\b/i;

/** More than one statement between two breakpoints? Only the first would run, without an error. */
export function hasSecondStatement(chunk: string): boolean {
  const bare = chunk.replace(TOKENS, (t) => (t.startsWith("-") || t.startsWith("/") ? " " : "x"));
  return /;\s*[^\s;]/.test(bare.replace(TRIGGER, ""));
}

/**
 * A plugin's migrations may only create, change, write and read its own objects (`<prefix>_*`), so
 * they can never touch a core table or another plugin's. Comments and strings are removed before the
 * scan; PRAGMA, ATTACH and anything but schema changes and writes are refused. A strict scan that may
 * refuse unusual but harmless SQL (name a CTE `<prefix>_…`); plugins still run with full trust.
 * Two statements without a breakpoint between them are refused too.
 */
export function checkPluginMigrations(id: string, migrations: readonly Migration[]): void {
  const prefix = `${id.replaceAll("-", "_")}_`;
  const ids = new Set<string>();
  for (const m of migrations) {
    if (!MIGRATION_ID.test(m.id) || ids.has(m.id)) {
      throw new Error(`Plugin ${id}: invalid or repeated migration id ${m.id}`);
    }
    ids.add(m.id);
    for (const statement of splitStatements(m.sql)) {
      checkStatement(id, m.id, prefix, statement);
      if (hasSecondStatement(statement))
        throw new Error(
          `Plugin ${id}: migration ${m.id} has two statements in a row: put a line "${BREAKPOINT}" between them`,
        );
    }
  }
}

/**
 * Applies the plugins' pending migrations, plugin by plugin in config order, each in its own scope
 * of `pw_migrations`. Checks them again first, so a registry built by hand cannot skip the scan.
 * Run after the core migrations. Returns the applied ids per plugin.
 */
export async function migratePlugins(
  db: Db,
  registry: PluginRegistry,
  options: { clock?: Clock } = {},
): Promise<Record<string, string[]>> {
  const applied: Record<string, string[]> = {};
  for (const plugin of registry) {
    if (plugin.migrations.length === 0) continue;
    checkPluginMigrations(plugin.id, plugin.migrations);
    applied[plugin.id] = await migrate(db, plugin.migrations, { scope: plugin.id, ...options });
  }
  return applied;
}
