import { IMPORT_TABLES, SEARCH_STATE_KEYS, SITE_IS_EMPTY } from "@pagewell/core";
import type { Db } from "@pagewell/core/db";
import { CliError } from "./config.js";

// The content of a filled site as SQL statements for D1 (ADR 0082).

/** D1 takes at most 100,000 bytes in one statement; the rest is room for names and the next column. */
const MAX_VALUES = 90_000;
/** Bytes of a long text per statement: two characters each. */
const CHUNK = 45_000;
/** The most D1 takes in one row. */
const MAX_ROW = 2_000_000;

type Value = string | number | null;
type Row = Record<string, Value>;

/**
 * A text as the hex of its bytes: no quote, line break or word of the content is ever SQL. A plain literal is not
 * enough: Wrangler takes the words `BEGIN TRANSACTION;` out of a file, also from the middle of a text.
 */
const textLiteral = (bytes: Buffer) => `CAST(x'${bytes.toString("hex")}' AS TEXT)`;

export function literal(value: Value): string {
  if (value === null) return "NULL";
  if (typeof value === "string") return textLiteral(Buffer.from(value, "utf8"));
  if (Number.isFinite(value)) return String(value);
  throw new TypeError(`No SQL literal for a ${typeof value}`);
}

/** A long text in parts, never cut inside a character. */
function chunks(text: string): Buffer[] {
  const bytes = Buffer.from(text, "utf8");
  const parts: Buffer[] = [];
  for (let start = 0; start < bytes.length; ) {
    let end = Math.min(start + CHUNK, bytes.length);
    while (end < bytes.length && ((bytes[end] as number) & 0xc0) === 0x80) end--;
    parts.push(bytes.subarray(start, end));
    start = end;
  }
  return parts;
}

/** One row: an `INSERT`, and an `UPDATE` per part of each text that does not fit in it. */
export function rowStatements(table: string, keys: readonly string[], row: Row): string[] {
  const where = keys.map((key) => `"${key}" = ${literal(row[key] as Value)}`).join(" AND ");
  const values: string[] = [];
  const updates: string[] = [];
  let length = 0;
  let bytes = 0;
  for (const [column, value] of Object.entries(row)) {
    const whole = literal(value);
    const fits = typeof value !== "string" || length + whole.length <= MAX_VALUES;
    values.push(fits ? whole : "''");
    if (fits) length += whole.length;
    else
      for (const part of chunks(value))
        updates.push(
          `UPDATE "${table}" SET "${column}" = "${column}" || ${textLiteral(part)} WHERE ${where}`,
        );
    bytes += typeof value === "string" ? Buffer.byteLength(value) : 8;
  }
  if (bytes > MAX_ROW)
    throw new CliError(1, `One row of ${table} is larger than 2 MB: Cloudflare D1 cannot hold it.`);
  const columns = Object.keys(row).map((column) => `"${column}"`);
  return [`INSERT INTO "${table}" (${columns.join(", ")}) VALUES (${values.join(", ")})`, ...updates];
}

/** The statements for every row of `table` that `where` keeps. */
async function tableStatements(db: Db, table: string, where: string): Promise<string[]> {
  const keys = await db.all<{ name: string }>(`SELECT name FROM pragma_table_info('${table}') WHERE pk > 0`);
  const rows = await db.all<Row>(`SELECT * FROM "${table}" WHERE ${where}`);
  return rows.flatMap((row) =>
    rowStatements(
      table,
      keys.map((key) => key.name),
      row,
    ),
  );
}

/**
 * Everything `importSite` wrote into `db`, for another empty site with the same accounts. The first statement stops
 * the file on a site that is not empty; the last one is the audit row, so finding `auditId` there means that all of it
 * arrived. The search index is left out, with its state: the site's frequent job builds it.
 */
export async function importStatements(db: Db): Promise<{ statements: string[]; auditId: string }> {
  const [audit] = await db.all<{ id: string }>("SELECT id FROM audit_log WHERE action = 'site.import'");
  if (!audit) throw new Error("this database was not filled by an import");
  const statements = [
    `SELECT json(CASE WHEN ${SITE_IS_EMPTY} THEN '1' ELSE 'guard' END)`,
    "PRAGMA defer_foreign_keys = on",
    "DELETE FROM settings",
  ];
  const notState = `key NOT IN (${SEARCH_STATE_KEYS.map(literal).join(", ")})`;
  for (const table of IMPORT_TABLES)
    statements.push(...(await tableStatements(db, table, table === "settings" ? notState : "1")));
  statements.push(
    "UPDATE site_version SET version = version + 1, bumped_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = 1",
    ...(await tableStatements(db, "audit_log", `id = ${literal(audit.id)}`)),
  );
  return { statements, auditId: audit.id };
}
