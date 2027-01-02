import type { Locale } from "@pagewell/schemas";
import { and, asc, count, desc, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { inIds } from "../../db/db.js";
import { media, posts, postTags, postTranslations, tagTranslations } from "../../db/schema/index.js";
import {
  cardColumns,
  coverJoin,
  type LiveCardRow,
  livePost,
  livePostById,
  livePostInCategory,
  postIn,
  type ReadDeps,
} from "./live.rules.js";

// Lists of live posts for public pages. Each function is one query unless it says otherwise.

/** Posts that carry the tag with this slug (in one locale). */
const hasTag = (locale: Locale, slug: string) =>
  inArray(
    posts.id,
    sql`(select ${postTags.postId} from ${postTags} inner join ${tagTranslations} on ${tagTranslations.tagId} = ${postTags.tagId} where ${tagTranslations.locale} = ${locale} and ${tagTranslations.slug} = ${slug})`,
  );

export type CardFilter = { categoryId?: string; tagSlug?: string; featured?: boolean };

const liveRule = (f: CardFilter & { ids?: readonly string[] }) => {
  if (f.ids) return and(livePostById, inIds(posts.id, f.ids));
  return f.categoryId ? livePostInCategory : livePost;
};

const filtered = (locale: Locale, f: CardFilter & { ids?: readonly string[] }) =>
  and(
    liveRule(f),
    f.categoryId ? eq(posts.categoryId, f.categoryId) : undefined,
    f.tagSlug ? hasTag(locale, f.tagSlug) : undefined,
    // Written out, not a parameter: SQLite uses the partial index only when it sees the value.
    f.featured ? sql`${posts.featured} = 1` : undefined,
  );

/** Newest first. `offset` pages a list (small sites: a plain offset is fine). */
export async function listLiveCards(
  deps: ReadDeps,
  locale: Locale,
  opts: CardFilter & { slugs?: readonly string[]; ids?: readonly string[]; limit: number; offset?: number },
): Promise<LiveCardRow[]> {
  const rows = await deps.db
    .select(cardColumns)
    .from(posts)
    .innerJoin(postTranslations, postIn(locale))
    .leftJoin(media, coverJoin)
    .where(
      and(filtered(locale, opts), opts.slugs ? inArray(postTranslations.slug, [...opts.slugs]) : undefined),
    )
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(opts.limit)
    .offset(opts.offset ?? 0);
  return rows as LiveCardRow[];
}

/** How many live posts match (for page numbers). */
export async function countLiveCards(deps: ReadDeps, locale: Locale, opts: CardFilter): Promise<number> {
  const [row] = await deps.db
    .select({ n: count() })
    .from(posts)
    .innerJoin(postTranslations, postIn(locale))
    .where(filtered(locale, opts));
  return row?.n ?? 0;
}

/**
 * The newest `perCategory` posts of each category, in one query. For each category the database reads its index from
 * the newest post on and stops when it has enough. A post without this language takes no place. Newest first. No
 * query for no category.
 */
export async function listLiveCardsPerCategory(
  deps: ReadDeps,
  locale: Locale,
  categoryIds: readonly string[],
  perCategory: number,
): Promise<LiveCardRow[]> {
  if (categoryIds.length === 0) return [];
  const newest = deps.db
    .select({ id: posts.id })
    .from(posts)
    .innerJoin(postTranslations, postIn(locale))
    .where(and(livePostInCategory, sql`${posts.categoryId} = c.value`))
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(perCategory);
  const rows = await deps.db
    .select(cardColumns)
    .from(sql`json_each(${JSON.stringify([...new Set(categoryIds)])}) c`)
    // A cross join keeps this order of the tables: else SQLite starts with all texts of the language.
    .crossJoin(posts)
    .crossJoin(postTranslations)
    .leftJoin(media, coverJoin)
    .where(and(inArray(posts.id, newest), postIn(locale)))
    .orderBy(desc(posts.publishedAt), desc(posts.id));
  return rows as LiveCardRow[];
}

/** Tags used by the live posts of one category, for a filter row. */
export async function listCategoryTags(deps: ReadDeps, locale: Locale, categoryId: string) {
  return deps.db
    .selectDistinct({ name: tagTranslations.name, slug: tagTranslations.slug })
    .from(posts)
    .innerJoin(postTags, eq(postTags.postId, posts.id))
    .innerJoin(
      tagTranslations,
      and(eq(tagTranslations.tagId, postTags.tagId), eq(tagTranslations.locale, locale)),
    )
    .innerJoin(postTranslations, postIn(locale))
    .where(and(livePostInCategory, eq(posts.categoryId, categoryId)))
    .orderBy(tagTranslations.name);
}

function neighbour(deps: ReadDeps, locale: Locale, publishedAt: string, newer: boolean) {
  return deps.db
    .select(cardColumns)
    .from(posts)
    .innerJoin(postTranslations, postIn(locale))
    .leftJoin(media, coverJoin)
    .where(and(livePost, newer ? gt(posts.publishedAt, publishedAt) : lt(posts.publishedAt, publishedAt)))
    .orderBy(newer ? asc(posts.publishedAt) : desc(posts.publishedAt))
    .limit(1);
}

/** The next older and next newer live post in this language, by publish time. Two queries. */
export async function listLiveNeighbours(
  deps: ReadDeps,
  locale: Locale,
  publishedAt: string,
): Promise<{ older?: LiveCardRow; newer?: LiveCardRow }> {
  const [older, newer] = await Promise.all([
    neighbour(deps, locale, publishedAt, false),
    neighbour(deps, locale, publishedAt, true),
  ]);
  return { older: older[0] as LiveCardRow | undefined, newer: newer[0] as LiveCardRow | undefined };
}
