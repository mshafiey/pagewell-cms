import type { Locale } from "@pagewell/schemas";
import { and, asc, eq, gt, gte, or, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { pages, pageTranslations, posts, postTranslations } from "../../db/schema/index.js";
import { livePage, livePost, postIn, type ReadDeps } from "./live.rules.js";

// The published-items feed (ADR 0062): published rows in the order they last changed, oldest first,
// so another system can follow along page by page. One indexed query per page.

/** Where a page of the feed starts: at a time (`since`), or after a `<time>|<id>` cursor. */
export type FeedStart = { since?: string | undefined; cursor?: string | undefined };

/** A post or page as the feed lists it. `changedAt` orders the feed and makes its cursor. */
export type FeedRow = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  imageId: string | null;
  publishedAt: string | null;
  changedAt: string;
};

/** The rows at or after `start`, by the time column `at` and then the id. */
export function feedAfter(at: SQLiteColumn, id: SQLiteColumn, start: FeedStart): SQL | undefined {
  if (start.since) return gte(at, start.since);
  const [time, last] = start.cursor?.split("|") ?? [];
  return time && last ? or(gt(at, time), and(eq(at, time), gt(id, last))) : undefined;
}

/** The cursor that continues after this row. */
export const feedCursor = (row: { changedAt: string; id: string }) => `${row.changedAt}|${row.id}`;

/** Live posts in one language, oldest change first. Any change of a post (also going live) moves it to the end. */
export async function listFeedPosts(
  deps: ReadDeps,
  locale: Locale,
  start: FeedStart,
  limit: number,
): Promise<FeedRow[]> {
  return deps.db
    .select({
      id: posts.id,
      slug: postTranslations.slug,
      title: postTranslations.title,
      summary: postTranslations.summary,
      imageId: posts.coverMediaId,
      publishedAt: posts.publishedAt,
      changedAt: posts.updatedAt,
    })
    .from(posts)
    .innerJoin(postTranslations, postIn(locale))
    .where(and(livePost, feedAfter(posts.updatedAt, posts.id, start)))
    .orderBy(asc(posts.updatedAt), asc(posts.id))
    .limit(limit);
}

/** Live pages in one language, oldest change first. Their summary is the search description. */
export async function listFeedPages(
  deps: ReadDeps,
  locale: Locale,
  start: FeedStart,
  limit: number,
): Promise<FeedRow[]> {
  const rows = await deps.db
    .select({
      id: pages.id,
      slug: pageTranslations.slug,
      title: pageTranslations.title,
      summary: pageTranslations.seoDescription,
      publishedAt: pages.publishedAt,
      changedAt: pages.updatedAt,
    })
    .from(pages)
    .innerJoin(
      pageTranslations,
      and(eq(pageTranslations.pageId, pages.id), eq(pageTranslations.locale, locale)),
    )
    .where(and(livePage, feedAfter(pages.updatedAt, pages.id, start)))
    .orderBy(asc(pages.updatedAt), asc(pages.id))
    .limit(limit);
  return rows.map((r) => ({ ...r, imageId: null }));
}
