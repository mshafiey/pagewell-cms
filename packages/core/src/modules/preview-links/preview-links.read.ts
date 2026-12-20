import type { BlockEnvelope, Locale } from "@pagewell/schemas";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  media,
  pages,
  pageTranslations,
  posts,
  postTags,
  postTranslations,
  tagTranslations,
  users,
} from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import type { LivePost } from "../live/live.items.js";
import { cardColumns, coverJoin } from "../live/live.rules.js";

// The draft a guest preview link shows, read as the live page reads its published row (ADR 0041). NO
// permission check: only for the guest preview route, after `openPreviewLink` found a working link.
// Never in `@pagewell/core/public`. A row that is live, scheduled or trashed is not found.

type ReadDeps = Pick<Deps, "db" | "clock">;
const DRAFT = ["draft", "in_review"] as const;

/** A draft post in one language with its body, writer and tag names: one query, two with tags. */
export async function findPreviewPost(deps: ReadDeps, id: string, locale: Locale) {
  const [row] = await deps.db
    .select({
      ...cardColumns,
      body: postTranslations.body,
      seoTitle: postTranslations.seoTitle,
      seoDescription: postTranslations.seoDescription,
      authorName: users.displayName,
    })
    .from(posts)
    .innerJoin(
      postTranslations,
      and(eq(postTranslations.postId, posts.id), eq(postTranslations.locale, locale)),
    )
    .leftJoin(users, eq(users.id, posts.authorId))
    .leftJoin(media, coverJoin)
    .where(
      and(eq(posts.id, id), eq(posts.type, "post"), inArray(posts.status, DRAFT), isNull(posts.trashedAt)),
    )
    .limit(1);
  if (!row) return undefined;
  const tags = await deps.db
    .select({ name: tagTranslations.name })
    .from(postTags)
    .innerJoin(
      tagTranslations,
      and(eq(tagTranslations.tagId, postTags.tagId), eq(tagTranslations.locale, locale)),
    )
    .where(eq(postTags.postId, id))
    .orderBy(tagTranslations.name);
  // A draft has no go-live time yet: the page shows today, as it will on the day it goes live.
  const post: LivePost = { ...row, publishedAt: row.publishedAt ?? deps.clock.now() };
  return { post, tags: tags.map((t) => t.name) };
}

/** A draft page in one language with its sections. One query. */
export async function findPreviewPage(deps: ReadDeps, id: string, locale: Locale) {
  const [row] = await deps.db
    .select({
      id: pages.id,
      isHome: pages.isHome,
      title: pageTranslations.title,
      slug: pageTranslations.slug,
      blocks: pageTranslations.blocks,
      seoTitle: pageTranslations.seoTitle,
      seoDescription: pageTranslations.seoDescription,
    })
    .from(pages)
    .innerJoin(
      pageTranslations,
      and(eq(pageTranslations.pageId, pages.id), eq(pageTranslations.locale, locale)),
    )
    .where(and(eq(pages.id, id), inArray(pages.status, DRAFT), isNull(pages.trashedAt)))
    .limit(1);
  return row as (typeof row & { blocks: BlockEnvelope[] }) | undefined;
}
