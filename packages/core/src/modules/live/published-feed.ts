import { ItemFeedEntrySchema, type Locale, type PublishedItem } from "@pagewell/schemas";
import { and, asc, eq } from "drizzle-orm";
import { type KeysetStart, keysetAfter } from "../../db/keyset.js";
import { pages, pageTranslations, posts, postTranslations } from "../../db/schema/index.js";
import type { ItemPageEntry } from "../../plugins/item-pages.js";
import { livePage, livePost, postIn, type ReadDeps } from "./live.rules.js";

// The published-items feed (ADR 0062): published rows in the order they last changed, oldest first,
// so another system can follow along page by page. One indexed query per page.

/** A post or page as the feed lists it. `changedAt`, the live row's last change, orders the feed. */
export type PublishedRow = {
  id: string;
  /** The address after the language: `[slug]`, or none for the home page (as in the sitemap). */
  path: string[];
  title: string;
  summary: string | null;
  imageId: string | null;
  publishedAt: string | null;
  changedAt: string;
};

/** Live posts in one language, oldest change first. Any change of a post (also going live) moves it to the end. */
export async function listPublishedPosts(
  deps: ReadDeps,
  locale: Locale,
  start: KeysetStart,
  limit: number,
): Promise<PublishedRow[]> {
  const rows = await deps.db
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
    .where(and(livePost, keysetAfter(posts.updatedAt, posts.id, start)))
    .orderBy(asc(posts.updatedAt), asc(posts.id))
    .limit(limit);
  return rows.map(({ slug, ...r }) => ({ ...r, path: [slug] }));
}

/** Live pages in one language, oldest change first. Their summary is the search description. */
export async function listPublishedPages(
  deps: ReadDeps,
  locale: Locale,
  start: KeysetStart,
  limit: number,
): Promise<PublishedRow[]> {
  const rows = await deps.db
    .select({
      id: pages.id,
      slug: pageTranslations.slug,
      title: pageTranslations.title,
      summary: pageTranslations.seoDescription,
      isHome: pages.isHome,
      publishedAt: pages.publishedAt,
      changedAt: pages.updatedAt,
    })
    .from(pages)
    .innerJoin(
      pageTranslations,
      and(eq(pageTranslations.pageId, pages.id), eq(pageTranslations.locale, locale)),
    )
    .where(and(livePage, keysetAfter(pages.updatedAt, pages.id, start)))
    .orderBy(asc(pages.updatedAt), asc(pages.id))
    .limit(limit);
  return rows.map(({ isHome, slug, ...r }) => ({ ...r, path: isHome ? [] : [slug], imageId: null }));
}

/**
 * A plugin item as the feed shows it, from its plugin's `feed`, checked. Null when the plugin leaves
 * it out; `onRefused` hears of a `feed` that threw or gave something that does not fit (dropped too).
 * A plugin item's live copy changes only when it is published again, so its change time is `publishedAt`.
 */
export function itemFeedRow(
  entry: ItemPageEntry,
  item: PublishedItem,
  locale: Locale,
  onRefused: () => void,
): PublishedRow | null {
  let made: unknown;
  try {
    made = entry.page.feed?.(item.data, locale);
  } catch {
    onRefused();
    return null;
  }
  if (made === null || made === undefined) return null;
  const parsed = ItemFeedEntrySchema.safeParse(made);
  if (!parsed.success) {
    onRefused();
    return null;
  }
  const { title, summary, image } = parsed.data;
  return {
    id: item.id,
    path: [entry.page.base, item.slug],
    title,
    summary: summary ?? null,
    imageId: image ?? null,
    publishedAt: item.publishedAt,
    changedAt: item.publishedAt,
  };
}
