import type { Locale, RichTextDoc } from "@pagewell/schemas";
import { and, eq } from "drizzle-orm";
import {
  categories,
  categoryTranslations,
  media,
  pages,
  pageTranslations,
  posts,
  postTags,
  postTranslations,
  tagTranslations,
  users,
} from "../../db/schema/index.js";
import {
  cardColumns,
  coverJoin,
  type LiveCardRow,
  livePage,
  livePost,
  postChangedAt,
  type ReadDeps,
} from "./live.rules.js";

// One live item for a public page. One query each.

export type LivePost = LiveCardRow & {
  body: RichTextDoc;
  seoTitle: string | null;
  seoDescription: string | null;
  authorName: string | null;
  /** When the live post last changed (an edit, or going live). */
  updatedAt: string;
};

/** A live post by its slug in one locale, with its body, search texts and the writer's name. */
export async function findLivePost(
  deps: ReadDeps,
  locale: Locale,
  slug: string,
): Promise<LivePost | undefined> {
  const [row] = await deps.db
    .select({
      ...cardColumns,
      body: postTranslations.body,
      seoTitle: postTranslations.seoTitle,
      seoDescription: postTranslations.seoDescription,
      authorName: users.displayName,
      updatedAt: postChangedAt,
    })
    .from(posts)
    .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
    .leftJoin(users, eq(users.id, posts.authorId))
    .leftJoin(media, coverJoin)
    .where(and(livePost, eq(postTranslations.locale, locale), eq(postTranslations.slug, slug)));
  return row as LivePost | undefined;
}

/** The tags of one live post in one locale: name and slug. */
export async function listLiveTags(deps: ReadDeps, locale: Locale, postId: string) {
  return deps.db
    .select({ name: tagTranslations.name, slug: tagTranslations.slug })
    .from(postTags)
    .innerJoin(posts, eq(posts.id, postTags.postId))
    .innerJoin(
      tagTranslations,
      and(eq(tagTranslations.tagId, postTags.tagId), eq(tagTranslations.locale, locale)),
    )
    .where(and(livePost, eq(postTags.postId, postId)))
    .orderBy(tagTranslations.name);
}

const pageColumns = {
  id: pages.id,
  title: pageTranslations.title,
  blocks: pageTranslations.blocks,
  seoTitle: pageTranslations.seoTitle,
  seoDescription: pageTranslations.seoDescription,
};

/** A live page by its slug in one locale. The home page is found too: its public address is the language root. */
export async function findLivePage(deps: ReadDeps, locale: Locale, slug: string) {
  const [row] = await deps.db
    .select({ ...pageColumns, isHome: pages.isHome })
    .from(pages)
    .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
    .where(and(livePage, eq(pageTranslations.locale, locale), eq(pageTranslations.slug, slug)));
  return row;
}

/** The live home page in every locale it has. */
export async function findLiveHomePage(deps: ReadDeps) {
  return deps.db
    .select({ ...pageColumns, locale: pageTranslations.locale })
    .from(pages)
    .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
    .where(and(livePage, eq(pages.isHome, true)));
}

/** A category by its slug in one locale. Categories have no draft state. */
export async function findCategory(deps: ReadDeps, locale: Locale, slug: string) {
  const [row] = await deps.db
    .select({
      id: categoryTranslations.categoryId,
      name: categoryTranslations.name,
      description: categoryTranslations.description,
    })
    .from(categoryTranslations)
    .where(and(eq(categoryTranslations.locale, locale), eq(categoryTranslations.slug, slug)));
  return row;
}

/** Category names and slugs, in one locale or all (labels, menu links, sitemap). */
export async function listCategoryNames(deps: ReadDeps, locale?: Locale) {
  return deps.db
    .select({
      id: categories.id,
      locale: categoryTranslations.locale,
      name: categoryTranslations.name,
      slug: categoryTranslations.slug,
      icon: categories.icon,
      color: categories.color,
    })
    .from(categories)
    .innerJoin(categoryTranslations, eq(categoryTranslations.categoryId, categories.id))
    .where(locale ? eq(categoryTranslations.locale, locale) : undefined);
}

/** Every locale's slug of one live item, for `hreflang` links and the language switch. Empty when it is not live. */
export async function listLiveSlugs(deps: ReadDeps, kind: "post" | "page" | "category", id: string) {
  if (kind === "post") {
    return deps.db
      .select({ locale: postTranslations.locale, slug: postTranslations.slug })
      .from(postTranslations)
      .innerJoin(posts, eq(posts.id, postTranslations.postId))
      .where(and(livePost, eq(postTranslations.postId, id)));
  }
  if (kind === "page") {
    return deps.db
      .select({ locale: pageTranslations.locale, slug: pageTranslations.slug })
      .from(pageTranslations)
      .innerJoin(pages, eq(pages.id, pageTranslations.pageId))
      .where(and(livePage, eq(pageTranslations.pageId, id)));
  }
  return deps.db
    .select({ locale: categoryTranslations.locale, slug: categoryTranslations.slug })
    .from(categoryTranslations)
    .where(eq(categoryTranslations.categoryId, id));
}
