import type { Locale } from "@pagewell/schemas";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { inIds } from "../../db/db.js";
import {
  media,
  mediaTranslations,
  menus,
  pages,
  pageTranslations,
  posts,
  postTags,
  postTranslations,
  tagTranslations,
  themes,
} from "../../db/schema/index.js";
import { livePage, livePost, livePostById, postChangedAt, postIn, type ReadDeps } from "./live.rules.js";

// Site-wide reads for public pages: photos, menus, links, the sitemap and the live theme.

/**
 * Photos by id (not deleted) with the alt text in one locale; a photo with no text in that
 * locale gets another language's (only the main language is required). One query, any count.
 */
export async function listLiveMedia(deps: ReadDeps, locale: Locale, ids: readonly string[]) {
  if (ids.length === 0) return [];
  const rows = await deps.db
    .select({
      id: media.id,
      key: media.key,
      width: media.width,
      height: media.height,
      variants: media.variants,
      alt: mediaTranslations.alt,
      locale: mediaTranslations.locale,
    })
    .from(media)
    .leftJoin(mediaTranslations, eq(mediaTranslations.mediaId, media.id))
    // `+` keeps the database off the index of `deleted_at`: nearly every photo is in it, so it would read them all.
    .where(and(inIds(media.id, ids), sql`+${media.deletedAt} IS NULL`));
  const byId = new Map<string, Omit<(typeof rows)[number], "locale">>();
  for (const { locale: l, ...row } of rows) if (l === locale || !byId.has(row.id)) byId.set(row.id, row);
  return [...byId.values()];
}

/** The main and footer menus of one locale in one query; a missing menu is an empty list. */
export async function findSiteMenus(deps: ReadDeps, locale: Locale) {
  const rows = await deps.db
    .select({ key: menus.key, items: menus.items })
    .from(menus)
    .where(and(inArray(menus.key, ["main", "footer"]), eq(menus.locale, locale)));
  const of = (key: string) => rows.find((r) => r.key === key)?.items ?? [];
  return { main: of("main"), footer: of("footer") };
}

/** Slugs of live posts and pages in one locale by id (menu links), and which one is the home page. One query per kind asked. */
export async function listContentSlugs(
  deps: ReadDeps,
  locale: Locale,
  ids: { posts: readonly string[]; pages: readonly string[] },
) {
  const postRows = ids.posts.length
    ? await deps.db
        .select({ id: posts.id, slug: postTranslations.slug })
        .from(posts)
        .innerJoin(postTranslations, postIn(locale))
        .where(and(livePostById, inIds(posts.id, ids.posts)))
    : [];
  const pageRows = ids.pages.length
    ? await deps.db
        .select({ id: pages.id, slug: pageTranslations.slug, isHome: pages.isHome })
        .from(pages)
        .innerJoin(
          pageTranslations,
          and(eq(pageTranslations.pageId, pages.id), eq(pageTranslations.locale, locale)),
        )
        .where(and(livePage, inIds(pages.id, ids.pages)))
    : [];
  return [...postRows.map((r) => ({ ...r, isHome: false })), ...pageRows];
}

/**
 * Every live page and post address in one locale for the sitemap, without the home page (its address
 * is the language root). Pages first (few, and the main addresses of a site), then the newest posts. At most `limit` (a sitemap file holds 50,000). Two queries.
 */
export async function listLiveAddresses(deps: ReadDeps, locale: Locale, limit: number) {
  const pageRows = await deps.db
    .select({ slug: pageTranslations.slug, updatedAt: pages.updatedAt })
    .from(pages)
    .innerJoin(
      pageTranslations,
      and(eq(pageTranslations.pageId, pages.id), eq(pageTranslations.locale, locale)),
    )
    .where(and(livePage, eq(pages.isHome, false)))
    .orderBy(desc(pages.updatedAt), desc(pages.id))
    .limit(limit);
  const postRows = await deps.db
    .select({ slug: postTranslations.slug, updatedAt: postChangedAt, publishedAt: posts.publishedAt })
    .from(posts)
    .innerJoin(postTranslations, postIn(locale))
    .where(livePost)
    .orderBy(desc(posts.publishedAt))
    .limit(Math.max(limit - pageRows.length, 0));
  // A post scheduled in advance goes live after its last edit: its live date is the later one.
  const later = (a: string, b: string | null) => (b && b > a ? b : a);
  return [
    ...pageRows,
    ...postRows.map((r) => ({ slug: r.slug, updatedAt: later(r.updatedAt, r.publishedAt) })),
  ];
}

/** Every live page in one language, the home page first. */
export async function listLivePages(deps: ReadDeps, locale: Locale) {
  return deps.db
    .select({
      id: pages.id,
      isHome: pages.isHome,
      slug: pageTranslations.slug,
      title: pageTranslations.title,
      blocks: pageTranslations.blocks,
      seoTitle: pageTranslations.seoTitle,
      seoDescription: pageTranslations.seoDescription,
    })
    .from(pages)
    .innerJoin(
      pageTranslations,
      and(eq(pageTranslations.pageId, pages.id), eq(pageTranslations.locale, locale)),
    )
    .where(livePage)
    .orderBy(desc(pages.isHome), asc(pageTranslations.title));
}

/** The name of every tag a live post carries, in one language. */
export async function listTagNames(deps: ReadDeps, locale: Locale) {
  return deps.db
    .selectDistinct({ id: tagTranslations.tagId, name: tagTranslations.name, slug: tagTranslations.slug })
    .from(tagTranslations)
    .innerJoin(postTags, eq(postTags.tagId, tagTranslations.tagId))
    .innerJoin(posts, eq(posts.id, postTags.postId))
    .where(and(eq(tagTranslations.locale, locale), livePost))
    .orderBy(asc(tagTranslations.name));
}

/** The live theme with the time it changed (a cache key for parsed templates), or undefined. */
export async function findLiveTheme(deps: ReadDeps) {
  const [row] = await deps.db
    .select({ name: themes.name, files: themes.files, updatedAt: themes.updatedAt })
    .from(themes)
    .where(eq(themes.id, "live"));
  return row;
}
