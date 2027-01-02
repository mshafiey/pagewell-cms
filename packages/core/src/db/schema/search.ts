import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Where the rows of an entity are in the FTS5 table `search_index`: `id` is the `rowid` there. FTS5 has no index on
 * its other columns, so without this table each save reads all search rows to find its own (ADR 0111).
 */
export const searchRowIds = sqliteTable(
  "search_rows",
  {
    id: integer("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
  },
  (t) => [index("search_rows_entity").on(t.entityType, t.entityId)],
);
