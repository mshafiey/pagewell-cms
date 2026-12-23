import type { Db } from "@pagewell/core/db";

// Rows of a database on this computer as SQL statements for D1: a file has no bound values.

type Value = string | number | null;

/** A text goes as the hex of its bytes, so no quote or word of it is ever read as SQL. */
export function literal(value: Value): string {
  if (value === null) return "NULL";
  if (typeof value === "string") return `CAST(x'${Buffer.from(value, "utf8").toString("hex")}' AS TEXT)`;
  if (Number.isFinite(value)) return String(value);
  throw new TypeError(`No SQL literal for a ${typeof value}`);
}

/** A first statement that fails, and stops the file, unless `condition` holds on the site. */
export const guard = (condition: string) => `SELECT json(CASE WHEN ${condition} THEN '1' ELSE 'guard' END)`;

export function insertStatement(table: string, row: Record<string, Value>): string {
  const columns = Object.keys(row).map((column) => `"${column}"`);
  return `INSERT INTO "${table}" (${columns.join(", ")}) VALUES (${Object.values(row).map(literal).join(", ")})`;
}

/** An `INSERT` for every row of `table`. */
export async function tableStatements(db: Db, table: string): Promise<string[]> {
  const rows = await db.all<Record<string, Value>>(`SELECT * FROM "${table}"`);
  return rows.map((row) => insertStatement(table, row));
}
