import { and, desc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import {
  media,
  mediaTranslations,
  pages,
  pageTranslations,
  posts,
  postTranslations,
} from "../../db/schema/index.js";
import { LONG_BODY_CHARS } from "./seo.rules.js";

// The counts behind the "get found" tips. Published, untrashed content only. One query each.

const blank = (col: Parameters<typeof isNull>[0]) => or(isNull(col), sql`trim(${col}) = ''`);
const first = async (q: PromiseLike<{ n: number }[]>) => (await q)[0]?.n ?? 0;
const n = sql<number>`count(*)`;

const livePost = and(eq(posts.status, "published"), isNull(posts.trashedAt), isNotNull(posts.publishedAt));
const livePage = and(eq(pages.status, "published"), isNull(pages.trashedAt));

/** Photos (not deleted) with at least one empty description. */
export const countPhotosWithoutAlt = (db: Db) =>
  first(
    db
      .select({ n: sql<number>`count(distinct ${media.id})` })
      .from(media)
      .innerJoin(mediaTranslations, eq(mediaTranslations.mediaId, media.id))
      .where(and(isNull(media.deletedAt), sql`trim(${mediaTranslations.alt}) = ''`)),
  );

/** Translations of published posts and pages without a search description (two queries). */
export async function countMissingDescription(db: Db) {
  const [p, g] = await Promise.all([
    first(
      db
        .select({ n })
        .from(posts)
        .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
        .where(and(livePost, blank(postTranslations.seoDescription))),
    ),
    first(
      db
        .select({ n })
        .from(pages)
        .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
        .where(and(livePage, blank(pageTranslations.seoDescription))),
    ),
  ]);
  return p + g;
}

/** Translations of published posts with a long body and no summary. */
export const countLongWithoutSummary = (db: Db) =>
  first(
    db
      .select({ n })
      .from(posts)
      .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
      .where(
        and(
          livePost,
          blank(postTranslations.summary),
          sql`length(${postTranslations.body}) > ${LONG_BODY_CHARS}`,
        ),
      ),
  );

/** Published posts and pages (two queries). With none, there is nothing for search engines to find. */
export async function countPublished(db: Db) {
  const [p, g] = await Promise.all([
    first(db.select({ n }).from(posts).where(livePost)),
    first(db.select({ n }).from(pages).where(livePage)),
  ]);
  return p + g;
}

/** One item a gap names: what it is, its id, and the language and title (or file name) to show. */
export type SeoGapItem = { type: "post" | "page" | "media"; id: string; language: string; title: string };

/** The first `limit` live post and page translations without a search description (two queries). */
export async function listMissingDescription(db: Db, limit: number): Promise<SeoGapItem[]> {
  const [p, g] = await Promise.all([
    db
      .select({ id: posts.id, language: postTranslations.locale, title: postTranslations.title })
      .from(posts)
      .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
      .where(and(livePost, blank(postTranslations.seoDescription)))
      .orderBy(desc(posts.publishedAt))
      .limit(limit),
    db
      .select({ id: pages.id, language: pageTranslations.locale, title: pageTranslations.title })
      .from(pages)
      .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
      .where(and(livePage, blank(pageTranslations.seoDescription)))
      .limit(limit),
  ]);
  const items = [
    ...p.map((r) => ({ type: "post" as const, ...r })),
    ...g.map((r) => ({ type: "page" as const, ...r })),
  ];
  return items.slice(0, limit);
}

/** The first `limit` live post translations with a long body and no summary. */
export async function listLongWithoutSummary(db: Db, limit: number): Promise<SeoGapItem[]> {
  const rows = await db
    .select({ id: posts.id, language: postTranslations.locale, title: postTranslations.title })
    .from(posts)
    .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
    .where(
      and(
        livePost,
        blank(postTranslations.summary),
        sql`length(${postTranslations.body}) > ${LONG_BODY_CHARS}`,
      ),
    )
    .orderBy(desc(posts.publishedAt))
    .limit(limit);
  return rows.map((r) => ({ type: "post" as const, ...r }));
}

/** The first `limit` photo descriptions that are empty: the photo and the language that lacks one. */
export async function listPhotosWithoutAlt(db: Db, limit: number): Promise<SeoGapItem[]> {
  const rows = await db
    .select({ id: media.id, language: mediaTranslations.locale, title: media.filename })
    .from(media)
    .innerJoin(mediaTranslations, eq(mediaTranslations.mediaId, media.id))
    .where(and(isNull(media.deletedAt), sql`trim(${mediaTranslations.alt}) = ''`))
    .orderBy(desc(media.createdAt))
    .limit(limit);
  return rows.map((r) => ({ type: "media" as const, ...r }));
}
