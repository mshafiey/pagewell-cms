import type { MediaVariantWidth } from "@pagewell/schemas";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import {
  media,
  mediaTranslations,
  pages,
  postPluginFields,
  posts,
  postTranslations,
} from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";

// The conditions every public read shares: published and not in the trash. Drafts, items in
// review, scheduled items and trashed items never match.

/** What the public read side needs: the database only. */
export type ReadDeps = Pick<Deps, "db">;

/**
 * When a post last changed for its readers: its own edit, or a plugin field saved on it. Saving a field
 * moves the post's own time too (ADR 0072), but fields saved before that rule have only theirs. Same query,
 * no extra read.
 */
export const postChangedAt = sql<string>`max(${posts.updatedAt}, coalesce((select max(f.updated_at) from ${postPluginFields} f where f.post_id = ${posts.id}), ${posts.updatedAt}))`;

export const livePost = and(
  eq(posts.type, "post"),
  eq(posts.status, "published"),
  isNull(posts.trashedAt),
  isNotNull(posts.publishedAt),
);
/**
 * The same rule for posts asked by id or by category. `+` keeps the database off the indexes that start with `type` or
 * `status`: nearly every post is in them, so it would read them all.
 */
const livePlain = [sql`+${posts.type} = 'post'`, isNull(posts.trashedAt), isNotNull(posts.publishedAt)];
export const livePostById = and(...livePlain, sql`+${posts.status} = 'published'`);
export const livePostInCategory = and(...livePlain, eq(posts.status, "published"));
export const livePage = and(eq(pages.status, "published"), isNull(pages.trashedAt));
export const coverJoin = and(eq(media.id, posts.coverMediaId), isNull(media.deletedAt));

/** Post translations in one language, for an inner join. */
export const postIn = (locale: string) =>
  and(eq(postTranslations.postId, posts.id), eq(postTranslations.locale, locale));

/** The cover's alt text by the rule of `listLiveMedia`: in the post's language, else in another one. Same query. */
const coverAlt = sql<
  string | null
>`(select t.alt from ${mediaTranslations} t where t.media_id = ${media.id} order by t.locale = ${postTranslations.locale} desc, t.locale limit 1)`;

export const cardColumns = {
  id: posts.id,
  slug: postTranslations.slug,
  title: postTranslations.title,
  summary: postTranslations.summary,
  publishedAt: posts.publishedAt,
  categoryId: posts.categoryId,
  coverId: media.id,
  coverKey: media.key,
  coverWidth: media.width,
  coverHeight: media.height,
  coverVariants: media.variants,
  coverAlt,
};

/** A post as a list shows it. */
export type LiveCardRow = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  publishedAt: string;
  categoryId: string | null;
  /** The cover's media id; null without a cover (or with a deleted one). */
  coverId: string | null;
  coverKey: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
  coverVariants: MediaVariantWidth[] | null;
  coverAlt: string | null;
};
