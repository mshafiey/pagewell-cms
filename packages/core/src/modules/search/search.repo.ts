import { and, asc, eq, gt, inArray, isNotNull, isNull, type SQLWrapper, sql } from "drizzle-orm";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { type BatchStatement, type Db, runBatch } from "../../db/db.js";
import { items, pages, posts, searchRowIds, settings, siteDraft } from "../../db/schema/index.js";
import { filterOn, type ItemFilter } from "../items/items.public.js";
import { jobStateStatement, readSettingValue } from "../settings/settings.repo.js";
import { MARK_END, MARK_START } from "./search.text.js";

/**
 * The FTS5 table of the baseline as Drizzle sees it, only so inserts and deletes can join a batch.
 * Kept out of `db/schema` on purpose: drizzle-kit must not generate a normal table for it.
 */
const searchIndex = sqliteTable("search_index", {
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  locale: text("locale").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
});

export type IndexRow = { locale: string; title: string; body: string };
/** `item`: a plugin content type item with public pages (ADR 0042). */
export type IndexEntry = { type: "post" | "page" | "item"; id: string; rows: IndexRow[] };

/** Replaces all index rows of one entity (one batch). No rows = removed from search. */
export async function replaceIndex(db: Db, entry: IndexEntry) {
  await runBatch(db, replaceIndexStatements(db, [entry]));
}

/** Batch statements: replace all index rows of these entities (to join a bigger batch). */
export function replaceIndexStatements(db: Db, entries: readonly IndexEntry[]) {
  return [...indexDeleteStatements(db, entries), ...indexInsertStatements(db, entries)];
}

/**
 * Batch statements: remove the rows of the entities `ids` (a query) of one type. They are found by `rowid`; their own
 * type and id are checked too, so a `rowid` that went to another entity never costs that one its row.
 */
const deleteRows = (db: Db, type: string, ids: SQLWrapper) => [
  db.delete(searchIndex).where(
    sql`rowid IN (SELECT id FROM search_rows WHERE entity_type = ${type} AND entity_id IN ${ids})
      AND ${searchIndex.entityType} = ${type} AND ${searchIndex.entityId} IN ${ids}`,
  ),
  db
    .delete(searchRowIds)
    .where(sql`${searchRowIds.entityType} = ${type} AND ${searchRowIds.entityId} IN ${ids}`),
];

/**
 * Batch statement: notes the rows added since the last note. A new row has a higher `rowid` than all others. It runs
 * before every use of `search_rows`, never after an insert (jobs have few queries to spend). So the first save notes all rows a site
 * has, also those an older version of this code added.
 */
export const noteNewRows = (db: Db) =>
  db.insert(searchRowIds).select(
    db
      .select({
        id: sql<number>`rowid`.as("id"),
        entityType: searchIndex.entityType,
        entityId: searchIndex.entityId,
      })
      .from(searchIndex)
      .where(sql`rowid > (SELECT coalesce(max(id), 0) FROM search_rows)`),
  );

/** Batch statements: remove the entries' rows, two per type after the note. */
function indexDeleteStatements(db: Db, entries: readonly IndexEntry[]) {
  const types = [...new Set(entries.map((e) => e.type))];
  const deletes = types.flatMap((type) => {
    const ids = entries.filter((e) => e.type === type).map((e) => e.id);
    return deleteRows(db, type, sql`(SELECT value FROM json_each(${JSON.stringify(ids)}))`);
  });
  return deletes.length > 0 ? [noteNewRows(db), ...deletes] : deletes;
}

/** Batch statements: remove every search row (the sandbox replaces all content at once). */
export const clearIndexStatements = (db: Db) => [db.delete(searchIndex), db.delete(searchRowIds)];

/** 5 columns: 20 rows per statement stays under the 100 bound parameters of hosted SQLite. */
const ROWS_PER_INSERT = 20;

/** Batch statements: add the entries' rows in a few multi-row inserts. */
export function indexInsertStatements(db: Db, entries: readonly IndexEntry[]) {
  const values = entries.flatMap((e) => e.rows.map((r) => ({ entityType: e.type, entityId: e.id, ...r })));
  const out: BatchStatement[] = [];
  for (let i = 0; i < values.length; i += ROWS_PER_INSERT) {
    out.push(db.insert(searchIndex).values(values.slice(i, i + ROWS_PER_INSERT)));
  }
  return out;
}

/**
 * Batch statements for applying the site preview: the pages of `ids` get the search rows that were
 * made when they were changed in the preview (`site_draft.search`). A removed page gets none.
 * `noteNewRows` must be earlier in the batch.
 */
export const searchRowsOfDraft = (db: Db, ids: SQLWrapper) => [
  ...deleteRows(db, "page", ids),
  db.insert(searchIndex).select(
    db
      .select({
        entityType: sql<string>`'page'`.as("entity_type"),
        entityId: sql<string>`substr(${siteDraft.key}, 6)`.as("entity_id"),
        locale: sql<string>`r.value->>'locale'`.as("locale"),
        title: sql<string>`r.value->>'title'`.as("title"),
        body: sql<string>`r.value->>'body'`.as("body"),
      })
      .from(siteDraft)
      .innerJoin(sql`json_each(${siteDraft.search}) r`, sql`true`)
      .where(sql`${siteDraft.key} LIKE 'page:%' AND ${siteDraft.search} IS NOT NULL`),
  ),
];

export type RawHit = {
  /** The index row: to read its whole text when the snippet shows no found word. */
  rowid: number;
  entity_type: "post" | "page" | "item";
  entity_id: string;
  locale: string;
  slug: string | null;
  /** The content type of an item hit (`<plugin id>:<name>`), else null. */
  item_type: string | null;
  /** 1 for the home page. */
  is_home: number | null;
  title: string;
  snippet: string;
  /** The first 200 characters of the body: shown when the snippet window held only hidden words. */
  head: string;
};

/**
 * One query: ranked, only live content even if the index is stale, with highlight markers and
 * the slug. `bm25` weights follow the column order: the 3 unindexed columns 0, title 10, body 1.
 */
export function searchRows(
  db: Db,
  match: string,
  where: {
    locale?: string | undefined;
    itemTypes?: readonly string[] | undefined;
    itemFilters?: Readonly<Record<string, ItemFilter>> | undefined;
  },
  limit: number,
  offset: number,
) {
  const { locale, itemTypes = [], itemFilters = {} } = where;
  const localeFilter = locale ? sql`AND s.locale = ${locale}` : sql``;
  // Items only of the types the caller names (their plugin is on and their page opted in to search),
  // and of each type only those its page filter shows (ADR 0046).
  const ofType = (t: string) => {
    const shown = filterOn(sql`i.published`, itemFilters[t]);
    return shown ? sql`(i.type = ${t} AND ${shown})` : sql`i.type = ${t}`;
  };
  const itemFilter = itemTypes.length
    ? sql`AND (s.entity_type <> 'item' OR ${sql.join(itemTypes.map(ofType), sql` OR `)})`
    : sql`AND s.entity_type <> 'item'`;
  return db.all<RawHit>(sql`
    SELECT s.rowid, s.entity_type, s.entity_id, s.locale,
      COALESCE(pt.slug, gt.slug, i.slug) AS slug, i.type AS item_type, g.is_home,
      highlight(search_index, 3, ${MARK_START}, ${MARK_END}) AS title,
      snippet(search_index, 4, ${MARK_START}, ${MARK_END}, '…', 24) AS snippet,
      substr(s.body, 1, 200) AS head
    FROM search_index s
    LEFT JOIN post_translations pt ON s.entity_type = 'post' AND pt.post_id = s.entity_id AND pt.locale = s.locale
    LEFT JOIN page_translations gt ON s.entity_type = 'page' AND gt.page_id = s.entity_id AND gt.locale = s.locale
    LEFT JOIN posts p ON s.entity_type = 'post' AND p.id = s.entity_id
    LEFT JOIN pages g ON s.entity_type = 'page' AND g.id = s.entity_id
    LEFT JOIN items i ON s.entity_type = 'item' AND i.id = s.entity_id
    WHERE search_index MATCH ${match} ${localeFilter} ${itemFilter}
      AND (i.published IS NOT NULL
        OR (COALESCE(p.status, g.status) = 'published' AND COALESCE(p.trashed_at, g.trashed_at) IS NULL))
    ORDER BY bm25(search_index, 0, 0, 0, 10, 1)
    LIMIT ${limit} OFFSET ${offset}`);
}

/**
 * The start of the indexed text of some rows, by row id (a direct read, no scan). `entity_id`
 * comes back too: a row id can go to another row between two queries, and the caller must see that.
 */
export function indexBodies(db: Db, rowids: readonly number[], maxChars: number) {
  return db.all<{ rowid: number; entity_id: string; body: string }>(
    sql`SELECT rowid, entity_id, substr(body, 1, ${maxChars}) AS body
      FROM search_index WHERE rowid IN (${sql.join([...rowids], sql`, `)})`,
  );
}

/** How far the index rebuild is: `done` = the text version every row has; `type` + `after` = where a running rebuild stopped. */
export type IndexState = { done: number; type?: "post" | "page"; after?: string };
const STATE_KEY = "searchIndex";
export const readIndexState = (db: Db) => readSettingValue<IndexState>(db, STATE_KEY);
export const indexStateStatement = (db: Db, value: IndexState) => jobStateStatement(db, STATE_KEY, value);

/**
 * How far the rebuild of plugin item rows is (its own key, so a page reindex never touches it):
 * `done` = the text version, `types` = the searchable content types it covers, `after` = where a
 * running rebuild stopped, `complete` = every live item of `types` has its rows.
 */
export type ItemIndexState = { done: number; types: string[]; after?: string; complete: boolean };
const ITEM_STATE_KEY = "searchIndexItems";
export const itemIndexStateStatement = (db: Db, value: ItemIndexState) =>
  jobStateStatement(db, ITEM_STATE_KEY, value);

/** The settings keys of both states: a restore leaves them out, so the index is built again. */
export const SEARCH_STATE_KEYS: readonly string[] = [STATE_KEY, ITEM_STATE_KEY];

/** Both rebuild states in one query: the job's whole cost when the index is up to date. */
export async function readRebuildStates(db: Db) {
  const rows = await db
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, [STATE_KEY, ITEM_STATE_KEY]));
  const of = <T>(key: string) => (rows.find((r) => r.key === key)?.value as T | undefined) ?? null;
  return { pages: of<IndexState>(STATE_KEY), items: of<ItemIndexState>(ITEM_STATE_KEY) };
}

/** The next live items of `types` after `after`, by id, with their live copy (1 query). Drafts never. */
export function listLiveItems(db: Db, types: readonly string[], after: string | undefined, limit: number) {
  return db
    .select({ id: items.id, type: items.type, locale: items.locale, published: items.published })
    .from(items)
    .where(
      and(
        inArray(items.type, [...types]),
        isNotNull(items.published),
        after ? gt(items.id, after) : undefined,
      ),
    )
    .orderBy(asc(items.id))
    .limit(limit);
}

/** The next live posts or pages after `after`, by id (1 query). */
export async function listLiveIds(db: Db, type: "post" | "page", after: string | undefined, limit: number) {
  const table = type === "post" ? posts : pages;
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(
      and(eq(table.status, "published"), isNull(table.trashedAt), after ? gt(table.id, after) : undefined),
    )
    .orderBy(asc(table.id))
    .limit(limit);
  return rows.map((r) => r.id);
}

/**
 * Batch statement: the job builds the rows of all live pages again, because the words of a list
 * belong to the pages that show it. A rebuild that is still at the posts reaches the pages anyway.
 */
export const reindexPagesStatement = (db: Db) =>
  jobStateStatement(db, STATE_KEY, { done: 0, type: "page" } satisfies IndexState, {
    unless: sql`${settings.value}->>'$.type' IS 'post'`,
  });
