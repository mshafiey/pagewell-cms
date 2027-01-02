import type { Locale, PublishedItem } from "@pagewell/schemas";
import { and, asc, count, desc, eq, inArray, isNotNull, or, type SQL, sql } from "drizzle-orm";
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
/**
 * One rule of a list a visitor narrows (ADR 0106). `field` may name a field in a group (`size.w`). `from` and `below` are for number
 * fields: `from` is included, `below` is not, and an item without the field never matches. `anyOf` keeps what one of its rules keeps.
 */
export type ItemRule =
  ItemFilter | { field: string; from?: number; below?: number } | { anyOf: readonly ItemRule[] };
/** One rule, or several that must all match. */
export type ItemWhere = ItemFilter | readonly ItemRule[];
/** The order of a list by one field; items without it come last, equal ones newest first. */
export type ItemOrder = { field: string; direction: "asc" | "desc" };
export type ItemQuery = { limit?: number; offset?: number; where?: ItemWhere; order?: ItemOrder };
/** A value a field has, and how many published items have it. */
export type ItemValue = { value: string | number; count: number };

/** What public plugin routes read: published copies of items only, never drafts. One query per call. */
export type ItemReader = {
  /** One item by its address; with `where`, only when it matches. */
  item(type: TypeRef, locale: Locale, slug: string, where?: ItemWhere): Promise<PublishedItem | null>;
  /** Newest first. */
  items(type: TypeRef, locale: Locale, limit?: number): Promise<PublishedItem[]>;
  /** Newest first or in `order`, from `offset`, optionally only those that match `where`. At most 50. */
  list(type: TypeRef, locale: Locale, query?: ItemQuery): Promise<PublishedItem[]>;
  /** How many `list` would find without a limit. */
  count(type: TypeRef, locale: Locale, where?: ItemWhere): Promise<number>;
  /** The values `field` has in the items that match `where`, the most used first. At most 100. */
  values(type: TypeRef, locale: Locale, field: string, where?: ItemWhere): Promise<ItemValue[]>;
  /** Items by id (any language), at most 50: e.g. the items another item names. */
  byIds(type: TypeRef, ids: readonly string[]): Promise<PublishedItem[]>;
};

/** A plain field name: it becomes a JSON path, so nothing else may reach the SQL. */
const FIELD = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/;
/** The same, or a field in a group: `size.w`, `title.pt-br`. */
const FIELD_PATH = /^[A-Za-z_][A-Za-z0-9_]{0,40}(?:\.[A-Za-z_][A-Za-z0-9_-]{0,40})?$/;
/** The most conditions one read takes, each with a path and a value: a database allows 100 of them in a query. */
const MAX_CONDITIONS = 30;
/** The most values `values` returns. */
const MAX_VALUES = 100;
/** Largest offset a list reads from: deeper pages would only scan rows. A larger one is refused. */
export const ITEM_LIST_MAX_OFFSET = 5000;

/** `field` equals the filter's value, or differs from it. */
function valueOn(field: SQL, where: ItemFilter): SQL {
  const raw = "equals" in where ? where.equals : where.not;
  if (!["string", "number", "boolean"].includes(typeof raw))
    throw new Error(`Not a field value: ${where.field}`);
  const value = typeof raw === "boolean" ? Number(raw) : raw;
  // `IS NOT` keeps the items without the field, where `!=` would drop them as NULL.
  return "equals" in where ? sql`${field} = ${value}` : sql`${field} IS NOT ${value}`;
}

/** The filter as SQL on a published-data column (`items.published`, or an aliased one in a raw query). */
export function filterOn(
  published: SQL | typeof items.published,
  where: ItemFilter | undefined,
): SQL | undefined {
  if (!where) return undefined;
  if (!FIELD.test(where.field)) throw new Error(`Not a field name: ${where.field}`);
  return valueOn(sql`json_extract(${published}, ${`$.${where.field}`})`, where);
}

/** A field of the published data, for a checked path only. */
function fieldAt(path: string): SQL {
  if (!FIELD_PATH.test(path)) throw new Error(`Not a field name: ${path}`);
  const quoted = path.split(".").map((name) => `."${name}"`);
  return sql`json_extract(${items.published}, ${`$${quoted.join("")}`})`;
}

const isNumber = (n: unknown) => n === undefined || (typeof n === "number" && Number.isFinite(n));

function rangeOn({ field, from, below }: { field: string; from?: number; below?: number }): SQL | undefined {
  if (!isNumber(from) || !isNumber(below) || (from === undefined && below === undefined))
    throw new Error(`Not a range: ${field}`);
  const value = fieldAt(field);
  return and(
    // A text is larger than every number for the database.
    sql`typeof(${value}) IN ('integer', 'real')`,
    from === undefined ? undefined : sql`${value} >= ${from}`,
    below === undefined ? undefined : sql`${value} < ${below}`,
  );
}

function ruleOn(rule: ItemRule): SQL | undefined {
  // An empty choice keeps nothing: it must not turn into "no rule".
  if ("anyOf" in rule) return or(...rule.anyOf.map(ruleOn)) ?? sql`0`;
  return "equals" in rule || "not" in rule ? valueOn(fieldAt(rule.field), rule) : rangeOn(rule);
}

const conditions = (rules: readonly ItemRule[]): number =>
  rules.reduce((n, rule) => {
    if ("anyOf" in rule) return n + conditions(rule.anyOf);
    // A range asks for the kind of value and for each of its ends.
    const { from, below } = rule as { from?: number; below?: number };
    return n + 1 + Number(from !== undefined) + Number(below !== undefined);
  }, 0);

const isRules = (where: ItemWhere): where is readonly ItemRule[] => Array.isArray(where);

function matches(where: ItemWhere | undefined): SQL | undefined {
  if (!where) return undefined;
  if (!isRules(where)) return filterOn(items.published, where);
  if (conditions(where) > MAX_CONDITIONS)
    throw new Error(`A list takes at most ${MAX_CONDITIONS} conditions`);
  return and(...where.map(ruleOn));
}

/** Newest first, after the chosen order. Text is sorted without capital letters, for a-z. */
function orderOf(order: ItemOrder | undefined): SQL[] {
  const newest = [desc(items.publishedAt), desc(items.id)];
  if (!order) return newest;
  const field = fieldAt(order.field);
  const way = order.direction === "desc" ? sql`DESC` : sql`ASC`;
  return [sql`${field} IS NULL`, sql`${field} COLLATE NOCASE ${way}`, ...newest];
}

const live = (type: TypeRef, locale: Locale, where?: ItemWhere) =>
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
        .orderBy(...orderOf(query.order))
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
    async values(type, locale, field, where) {
      const value = sql<string | number>`${fieldAt(field)}`;
      return (
        db
          .select({ value, count: count() })
          .from(items)
          .where(and(live(type, locale, where), sql`${value} IS NOT NULL`))
          // By its place: a database sees the bound path of a repeated expression as another one.
          .groupBy(sql`1`)
          .orderBy(desc(count()), sql`1`)
          .limit(MAX_VALUES)
      );
    },
    async byIds(type, ids) {
      const wanted = [...new Set(ids)].slice(0, PUBLIC_ITEMS_MAX);
      if (wanted.length === 0) return [];
      const rows = await db
        .select(columns)
        .from(items)
        // `+` keeps the database off the indexes of `type`: with them it reads every item of the type.
        .where(and(inArray(items.id, wanted), sql`+${items.type} = ${type.id}`, isNotNull(items.published)));
      return rows.map(toPublished);
    },
  };
}

/** The most ids `listLiveItemIds` gives: every place in a list that an offset can reach. */
export const ITEM_IDS_MAX = ITEM_LIST_MAX_OFFSET + PUBLIC_ITEMS_MAX;

/** The ids of the items `list` finds, in its order, without their content. One query. */
export async function listLiveItemIds(
  db: Db,
  type: TypeRef,
  locale: Locale,
  { where, order }: Pick<ItemQuery, "where" | "order">,
): Promise<string[]> {
  const rows = await db
    .select({ id: items.id })
    .from(items)
    .where(live(type, locale, where))
    .orderBy(...orderOf(order))
    .limit(ITEM_IDS_MAX);
  return rows.map((row) => row.id);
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
