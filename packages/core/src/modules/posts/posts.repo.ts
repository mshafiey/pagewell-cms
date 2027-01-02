import type { ContentStatus, Post, PostCounts, PostListQuery, ReviewNote } from "@pagewell/schemas";
import {
  and,
  desc,
  eq,
  exists,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { type Db, guardedUpdatedAt, runBatch, runGuarded } from "../../db/db.js";
import { posts, postTags, postTranslations } from "../../db/schema/index.js";
import { aiTouched, countEntries } from "../entry-queries.js";
import type { KeepRead } from "../items/items.kept.js";
import { mainFirst, mainLocale } from "../main-first.js";
import { deleteLinksOf } from "../preview-links/preview-links.repo.js";

type PostRow = typeof posts.$inferSelect;

function toPost(row: PostRow, translations: Post["translations"], tagIds: string[]): Post {
  const { type: _type, ...rest } = row;
  return { ...rest, tagIds, translations };
}

type TranslationRow = typeof postTranslations.$inferSelect & { main: string | null };

function toTranslation({ postId: _postId, main: _main, ...t }: TranslationRow) {
  return {
    ...t,
    summary: t.summary ?? undefined,
    seoTitle: t.seoTitle ?? undefined,
    seoDescription: t.seoDescription ?? undefined,
  };
}

/** Posts with translations and tags: 3 queries for any number of ids. Order follows `ids`. */
export async function loadPosts(db: Db, ids: string[]): Promise<Post[]> {
  if (ids.length === 0) return [];
  const [rows, trs, tags] = await Promise.all([
    db
      .select()
      .from(posts)
      // `+` keeps the database off the indexes of `type`: every post is in them, so it would read them all.
      .where(and(inArray(posts.id, ids), sql`+${posts.type} = 'post'`)),
    db
      .select({ ...getTableColumns(postTranslations), main: mainLocale })
      .from(postTranslations)
      .where(inArray(postTranslations.postId, ids)),
    db.select().from(postTags).where(inArray(postTags.postId, ids)),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    if (!row) return [];
    const own = trs.filter((t) => t.postId === id);
    const translations = mainFirst(own.map(toTranslation), own[0]?.main) as Post["translations"];
    const tagIds = tags
      .filter((t) => t.postId === id)
      .map((t) => t.tagId)
      .sort();
    return [toPost(row, translations, tagIds)];
  });
}

export async function findPost(db: Db, id: string): Promise<Post | undefined> {
  return (await loadPosts(db, [id]))[0];
}

// `!` is the LIKE escape character (declared with ESCAPE below): SQLite has no default one.
const escapeLike = (s: string) => s.replace(/[!%_]/g, (c) => `!${c}`);

/** Title or summary contains `q` (both stored normalized). */
function matchesText(q: string): SQL {
  const like = `%${escapeLike(q)}%`;
  return sql`(${postTranslations.title} LIKE ${like} ESCAPE '!' OR ${postTranslations.summary} LIKE ${like} ESCAPE '!')`;
}

/** Newest update first. Cursor `<updatedAt>|<id>`. Returns up to `limit` rows (one query). */
export async function listPostIds(db: Db, query: PostListQuery, q: string | undefined, limit: number) {
  const [cursorAt, cursorId] = query.cursor?.split("|") ?? [];
  const translation = (extra: SQL | undefined) =>
    db
      .select({ one: postTranslations.postId })
      .from(postTranslations)
      .where(and(eq(postTranslations.postId, posts.id), extra));
  const where = and(
    eq(posts.type, "post"),
    query.trashed === "true" ? isNotNull(posts.trashedAt) : isNull(posts.trashedAt),
    query.status ? eq(posts.status, query.status) : undefined,
    query.categoryId ? eq(posts.categoryId, query.categoryId) : undefined,
    query.authorId ? eq(posts.authorId, query.authorId) : undefined,
    query.locale ? exists(translation(eq(postTranslations.locale, query.locale))) : undefined,
    query.ai === "true" ? aiTouched(db, posts, "post") : undefined,
    q ? exists(translation(matchesText(q))) : undefined,
    cursorAt && cursorId
      ? or(lt(posts.updatedAt, cursorAt), and(eq(posts.updatedAt, cursorAt), lt(posts.id, cursorId)))
      : undefined,
  );
  return db
    .select({ id: posts.id, updatedAt: posts.updatedAt })
    .from(posts)
    .where(where)
    .orderBy(desc(posts.updatedAt), desc(posts.id))
    .limit(limit);
}

const IN_WORK: ContentStatus[] = ["draft", "in_review", "scheduled"];

/**
 * Counts for the posts list tabs. Published posts are nearly all posts of a grown site, and every change to them
 * makes a new site version, so their part can be kept (ADR 0111). The posts in work are counted each time.
 */
export async function countPostTabs(db: Db, keep: KeepRead = (_key, read) => read()): Promise<PostCounts> {
  const count = (...statuses: ContentStatus[]) =>
    countEntries(db, posts, "post", and(eq(posts.type, "post"), inArray(posts.status, statuses)));
  const [inWork, live] = await Promise.all([
    count(...IN_WORK),
    keep("posts:published", () => count("published")),
  ]);
  return { ...inWork, published: live.published, trash: inWork.trash + live.trash };
}

function childStatements(db: Db, post: Post): BatchItem<"sqlite">[] {
  const trs = post.translations.map((t) => ({ ...t, postId: post.id }));
  const tags = post.tagIds.map((tagId) => ({ postId: post.id, tagId }));
  return [
    db.insert(postTranslations).values(trs),
    ...(tags.length ? [db.insert(postTags).values(tags)] : []),
  ];
}

const contentColumns = (p: Post) => ({
  categoryId: p.categoryId,
  coverMediaId: p.coverMediaId,
  featured: p.featured,
  updatedAt: p.updatedAt,
});

export async function insertPost(db: Db, post: Post) {
  const { translations: _t, tagIds: _g, ...row } = post;
  await runBatch(db, [db.insert(posts).values({ ...row, type: "post" }), ...childStatements(db, post)]);
}

/**
 * Replaces content (columns, translations, tags). `before` statements run first in the same batch
 * (the revision snapshot), so a failed save never leaves a stray revision.
 */
export function replacePostContent(db: Db, post: Post, seen: Post, before: BatchItem<"sqlite">[]) {
  // False when the post changed since the service read `seen` (status or updatedAt): nothing is written.
  return runGuarded(db, [
    ...before,
    db
      .update(posts)
      .set({ ...contentColumns(post), updatedAt: guardedUpdatedAt(seen, post.updatedAt) })
      .where(and(eq(posts.id, post.id), eq(posts.type, "post"))),
    db.delete(postTranslations).where(eq(postTranslations.postId, post.id)),
    db.delete(postTags).where(eq(postTags.postId, post.id)),
    ...childStatements(db, post),
  ]);
}

type Workflow = {
  status: ContentStatus;
  publishAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  reviewNote: ReviewNote | null;
};

/** Changes the status of the version the service read (`seen`) only. False = changed meanwhile, words too. */
export async function updateWorkflow(db: Db, seen: Pick<Post, "id" | "status" | "updatedAt">, to: Workflow) {
  const rows = await db
    .update(posts)
    .set(to)
    .where(
      and(
        eq(posts.id, seen.id),
        eq(posts.type, "post"),
        eq(posts.status, seen.status),
        eq(posts.updatedAt, seen.updatedAt),
        isNull(posts.trashedAt),
      ),
    )
    .returning({ id: posts.id });
  return rows.length > 0;
}

/** Moves a draft or in-review post to the trash. False = it was published or trashed meanwhile. */
export async function trashDraft(db: Db, id: string, now: string) {
  // One batch: the draft's guest links end with the trash, for good (ADR 0061). When nothing was trashed,
  // the post is live, scheduled or trashed already, and its links ended then.
  const [rows] = await runBatch(db, [
    db
      .update(posts)
      .set({ trashedAt: now, updatedAt: now })
      .where(
        and(
          eq(posts.id, id),
          eq(posts.type, "post"),
          isNull(posts.trashedAt),
          inArray(posts.status, ["draft", "in_review"]),
        ),
      )
      .returning({ id: posts.id }),
    deleteLinksOf(db, "post", id),
  ]);
  return (rows as unknown[]).length > 0;
}

export async function untrash(db: Db, id: string, now: string) {
  await db
    .update(posts)
    .set({ trashedAt: null, updatedAt: now })
    .where(and(eq(posts.id, id), eq(posts.type, "post")));
}

/** Moves the draft posts among `ids` to review with one note, in one statement. Returns the ids moved. */
export async function draftsToReview(
  db: Db,
  ids: string[],
  updatedAt: string,
  reviewNote: ReviewNote | null,
) {
  const rows = await db
    .update(posts)
    .set({ status: "in_review", publishAt: null, updatedAt, reviewNote })
    .where(
      and(inArray(posts.id, ids), eq(posts.type, "post"), eq(posts.status, "draft"), isNull(posts.trashedAt)),
    )
    .returning({ id: posts.id });
  return rows.map((r) => r.id);
}
