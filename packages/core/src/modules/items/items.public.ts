import type { Locale, PublishedItem } from "@pagewell/schemas";
import { and, asc, count, desc, eq, inArray, isNotNull, type SQL, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { type KeysetStart, keysetAfter } from "../../db/keyset.js";
import { items } from "../../db/schema/index.js";

/** The most items one public read returns. */
export const PUBLIC_ITEMS_MAX = 50;

type TypeRef = { readonly id: string };

type FieldValue = string | number | boolean;
/**
 * A rule on one published top-level `field`: `equals` keeps the items where it has that value (e.g.
 * the items that name one other item), `not` keeps those where it differs or is missing (e.g. not sold).
 */
export type ItemFilter = { field: string; equals: FieldValue } | { field: string; not: FieldValue };
export type ItemQuery = { limit?: number; offset?: number; where?: ItemFilter };

/** What public plugin routes read: published copies of items only, never drafts. One query per call. */
export type ItemReader = {
  /** One item by its address; with `where`, only when it matches. */
  item(type: TypeRef, locale: Locale, slug: string, where?: ItemFilter): Promise<PublishedItem | null>;
  /** Newest first. */
  items(type: TypeRef, locale: Locale, limit?: number): Promise<PublishedItem[]>;
  /** Newest first, from `offset`, optionally only those that match `where`. At most 50. */
  list(type: TypeRef, locale: Locale, query?: ItemQuery): Promise<PublishedItem[]>;
  /** How many `list` would find without a limit. */
  count(type: TypeRef, locale: Locale, where?: ItemFilter): Promise<number>;
  /** Items by id (any language), at most 50: e.g. the items another item names. */
  byIds(type: TypeRef, ids: readonly string[]): Promise<PublishedItem[]>;
};

/** A plain field name: it becomes a JSON path, so nothing else may reach the SQL. */
const FIELD = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/;
/** Largest offset a list reads from: deeper pages would only scan rows. A larger one is refused. */
export const ITEM_LIST_MAX_OFFSET = 5000;

/** The filter as SQL on a published-data column (`items.published`, or an aliased one in a raw query). */
export function filterOn(
  published: SQL | typeof items.published,
  where: ItemFilter | undefined,
): SQL | undefined {
  if (!where) return undefined;
  if (!FIELD.test(where.field)) throw new Error(`Not a field name: ${where.field}`);
  const raw = "equals" in where ? where.equals : where.not;
  if (!["string", "number", "boolean"].includes(typeof raw))
    throw new Error(`Not a field value: ${where.field}`);
  const value = typeof raw === "boolean" ? Number(raw) : raw;
  const field = sql`json_extract(${published}, ${`$.${where.field}`})`;
  // `IS NOT` keeps the items without the field, where `!=` would drop them as NULL.
  return "equals" in where ? sql`${field} = ${value}` : sql`${field} IS NOT ${value}`;
}

const matches = (where: ItemFilter | undefined) => filterOn(items.published, where);

const live = (type: TypeRef, locale: Locale, where?: ItemFilter) =>
  and(eq(items.type, type.id), eq(items.locale, locale), isNotNull(items.published), matches(where));

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(min, Math.trunc(n) || 0), max);

type LiveRow = Pick<typeof items.$inferSelect, "id" | "locale" | "slug" | "published" | "publishedAt">;
const columns = {
  id: items.id,
  locale: items.locale,
  slug: items.slug,
  published: items.published,
  publishedAt: items.publishedAt,
};

const toPublished = (row: LiveRow): PublishedItem => ({
  id: row.id,
  locale: row.locale as Locale,
  slug: row.slug,
  data: row.published ?? {},
  publishedAt: row.publishedAt ?? "",
});

export function itemReader(db: Db): ItemReader {
  return {
    async item(type, locale, slug, where) {
      const [row] = await db
        .select(columns)
        .from(items)
        .where(and(live(type, locale, where), eq(items.slug, slug)))
        .limit(1);
      return row ? toPublished(row) : null;
    },
    async items(type, locale, limit = PUBLIC_ITEMS_MAX) {
      const rows = await db
        .select(columns)
        .from(items)
        .where(live(type, locale))
        .orderBy(desc(items.publishedAt), desc(items.id))
        .limit(Math.min(Math.max(1, limit), PUBLIC_ITEMS_MAX));
      return rows.map(toPublished);
    },
    async list(type, locale, query = {}) {
      const offset = Math.max(0, Math.trunc(query.offset ?? 0) || 0);
      // Refused, not clamped: a clamped offset would repeat the last window as if it were a new page.
      if (offset > ITEM_LIST_MAX_OFFSET)
        throw new Error(`An item list reads from offset ${ITEM_LIST_MAX_OFFSET} at most`);
      const rows = await db
        .select(columns)
        .from(items)
        .where(live(type, locale, query.where))
        .orderBy(desc(items.publishedAt), desc(items.id))
        .limit(clamp(query.limit ?? PUBLIC_ITEMS_MAX, 1, PUBLIC_ITEMS_MAX))
        .offset(offset);
      return rows.map(toPublished);
    },
    async count(type, locale, where) {
      const [row] = await db
        .select({ n: count() })
        .from(items)
        .where(live(type, locale, where));
      return row?.n ?? 0;
    },
    async byIds(type, ids) {
      const wanted = [...new Set(ids)].slice(0, PUBLIC_ITEMS_MAX);
      if (wanted.length === 0) return [];
      const rows = await db
        .select(columns)
        .from(items)
        .where(and(eq(items.type, type.id), inArray(items.id, wanted), isNotNull(items.published)));
      return rows.map(toPublished);
    },
  };
}

/** Slugs of a type's published items in one language (those that match `where`), newest first: the sitemap. One query. */
export async function listLiveItemSlugs(
  db: Db,
  type: TypeRef,
  locale: Locale,
  limit: number,
  where?: ItemFilter,
) {
  return (await listLiveItemAddresses(db, type, locale, limit, where)).map((r) => r.slug);
}

/** The same, each with when it was last published (its live content's last change, for `lastmod`). */
export async function listLiveItemAddresses(
  db: Db,
  type: TypeRef,
  locale: Locale,
  limit: number,
  where?: ItemFilter,
): Promise<{ slug: string; publishedAt: string | null }[]> {
  return db
    .select({ slug: items.slug, publishedAt: items.publishedAt })
    .from(items)
    .where(live(type, locale, where))
    .orderBy(desc(items.publishedAt))
    .limit(limit);
}

/**
 * A type's published items in one language for the feed (ADR 0062), oldest publish first: publishing
 * again moves an item to the end. Only those that match `where` (the page filter). One query.
 */
export async function listPublishedItems(
  db: Db,
  type: TypeRef,
  locale: Locale,
  start: KeysetStart,
  limit: number,
  where?: ItemFilter,
): Promise<PublishedItem[]> {
  const rows = await db
    .select(columns)
    .from(items)
    .where(and(live(type, locale, where), keysetAfter(items.publishedAt, items.id, start)))
    .orderBy(asc(items.publishedAt), asc(items.id))
    .limit(limit);
  return rows.map(toPublished);
}
