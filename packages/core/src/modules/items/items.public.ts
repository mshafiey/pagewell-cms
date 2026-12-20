import type { Locale, PublishedItem } from "@pagewell/schemas";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { items } from "../../db/schema/index.js";

/** The most items one public read returns. */
export const PUBLIC_ITEMS_MAX = 50;

type TypeRef = { readonly id: string };

/** What public plugin routes read: published copies of items only, never drafts. One query per call. */
export type ItemReader = {
  item(type: TypeRef, locale: Locale, slug: string): Promise<PublishedItem | null>;
  /** Newest first. */
  items(type: TypeRef, locale: Locale, limit?: number): Promise<PublishedItem[]>;
};

const live = (type: TypeRef, locale: Locale) =>
  and(eq(items.type, type.id), eq(items.locale, locale), isNotNull(items.published));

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
    async item(type, locale, slug) {
      const [row] = await db
        .select(columns)
        .from(items)
        .where(and(live(type, locale), eq(items.slug, slug)))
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
  };
}
