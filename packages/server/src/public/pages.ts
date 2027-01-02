import {
  bodyMediaIds,
  countLiveCards,
  findCategory,
  findLiveHomePage,
  findLivePage,
  findLivePost,
  type LivePost,
  listCategoryTags,
  listLiveCards,
  listLiveNeighbours,
  listLivePostFields,
  listLiveSlugs,
  listLiveTags,
  livePageData,
  pageBlocks,
} from "@pagewell/core/public";
import {
  categoryRouteData,
  href,
  mediaUrl,
  type PageInput,
  postRouteData,
  type Seo,
  shareImageUrl,
  viewMediaIds,
} from "@pagewell/render";
import type { Block, Locale } from "@pagewell/schemas";
import type { Context } from "hono";
import type { PublicEnv } from "../env.js";
import { keepReads, MOVED_CACHE, tagParam } from "./cache.js";
import { drawPage } from "./draw.js";
import { type LiveSite, loadSite, settingsOf } from "./site.js";
import { withPostData } from "./structured-data.js";

// One function per page kind: read the published rows, give the theme their data. `null` = not found.

type C = Context<PublicEnv>;
export const CATEGORY_PAGE_SIZE = 12;
/** The welcome of a site without a Home page in this language: its newest posts. */
const WELCOME_POSTS = 6;

/** The item's address in each language the site uses (rows hold a stored language as text). */
export const alternates = (
  rows: readonly { locale: string; slug: string }[],
  live: Pick<LiveSite, "site">,
  prefix: string[] = [],
) =>
  live.site.settings.locales.flatMap((locale) => {
    const row = rows.find((r) => r.locale === locale);
    return row ? [{ locale, path: href(locale, [...prefix, row.slug]) }] : [];
  });

/** A page made of sections: their lists, photos and post lists are read only when it is drawn. */
const drawSections = (c: C, live: LiveSite, seo: Seo, page: PageInput) =>
  drawPage(
    live,
    seo,
    page.isHome ? "home" : "page",
    () => livePageData(c.get("deps"), live.site, live.rows, page),
    log(c),
  );

const log = (c: C) => c.get("deps").log;

export async function homePage(c: C, locale: Locale) {
  const home = (await findLiveHomePage(c.get("deps"))).find((r) => r.locale === locale);
  const { blocks, mediaIds } = pageBlocks(home?.blocks ?? []);
  const live = await loadSite(c, locale, mediaIds);
  if (!live.localeOk) return null;
  const name = live.site.ctx.site.name;
  const seo: Seo = {
    title: home?.seoTitle ?? name,
    path: href(locale),
    alternates: live.site.settings.locales.map((l) => ({ locale: l, path: href(l) })),
    ...(home?.seoDescription && { description: home.seoDescription }),
  };
  const welcome: Block[] = [
    { id: "front", type: "latest-posts", data: { heading: name, count: WELCOME_POSTS } },
  ];
  const page = {
    id: home?.id ?? "",
    title: home?.title ?? name,
    url: href(locale),
    isHome: true,
    blocks: home ? blocks : welcome,
  };
  return drawSections(c, live, seo, page);
}

async function postPage(c: C, locale: Locale, slug: string, post: LivePost) {
  const deps = c.get("deps");
  // Plugin fields first: their photos load with the body's in the one media read.
  const { settings } = await settingsOf(c);
  const fields = await listLivePostFields(deps, settings, post.id, locale);
  const mediaIds = [...bodyMediaIds(post.body.content), ...viewMediaIds(Object.values(fields))];
  const live = await loadSite(c, locale, mediaIds, settings);
  if (!live.localeOk) return null;
  const [cards, tags, slugs, near] = await Promise.all([
    post.categoryId ? listLiveCards(deps, locale, { categoryId: post.categoryId, limit: 4 }) : [],
    listLiveTags(deps, locale, post.id),
    listLiveSlugs(deps, "post", post.id),
    listLiveNeighbours(deps, locale, post.publishedAt),
  ]);
  const cat = post.categoryId ? live.site.categories.get(post.categoryId) : undefined;
  const tagUrl = (tag: string) =>
    cat && `${href(locale, ["category", cat.slug])}?tag=${encodeURIComponent(tag)}`;
  const description = post.seoDescription ?? post.summary;
  const seo: Seo = {
    title: post.seoTitle ?? post.title,
    path: href(locale, [slug]),
    type: "article",
    publishedAt: post.publishedAt,
    ...(post.updatedAt > post.publishedAt && { modifiedAt: post.updatedAt }),
    alternates: alternates(slugs, live),
    ...(post.authorName && { author: post.authorName }),
    ...(description && { description }),
    ...(post.coverKey && { image: shareImageUrl(post.coverKey, post.coverVariants) }),
  };
  const more = {
    tags: tags.map((t) => ({ name: t.name, ...(cat && { url: tagUrl(t.slug) }) })),
    cards,
    older: near.older,
    newer: near.newer,
    fields,
  };
  const facts = { categorySlug: cat?.slug ?? null, tags: tags.map((t) => t.name), postFields: fields };
  return drawPage(
    live,
    withPostData(live.site, seo, post, facts, log(c)),
    "post",
    () => ({ site: live.site, data: postRouteData(live.site, post, more) }),
    log(c),
  );
}

/**
 * A post first, then a page: the two kinds share the `/{locale}/{slug}/` address. The home page has
 * one address, the language root: its slug redirects there, for minutes only (the owner may pick another home page).
 */
export async function slugPage(c: C, locale: Locale, slug: string) {
  const deps = c.get("deps");
  const post = await findLivePost(deps, locale, slug);
  if (post) return postPage(c, locale, slug, post);
  const page = await findLivePage(deps, locale, slug);
  if (!page) return null;
  const { blocks, mediaIds } = pageBlocks(page.blocks ?? []);
  const live = await loadSite(c, locale, mediaIds);
  if (!live.localeOk) return null;
  if (page.isHome) return c.body(null, 301, { location: href(locale), "cache-control": MOVED_CACHE });
  const seo: Seo = {
    title: page.seoTitle ?? page.title,
    path: href(locale, [slug]),
    alternates: alternates(await listLiveSlugs(deps, "page", page.id), live),
    ...(page.seoDescription && { description: page.seoDescription }),
  };
  return drawSections(c, live, seo, {
    id: page.id,
    title: page.title,
    url: href(locale, [slug]),
    isHome: false,
    blocks,
  });
}

/** Page numbers to show: first, last and two each side of the current one. */
export const windowOf = (count: number, page: number) =>
  Array.from({ length: count }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === count || Math.abs(n - page) <= 2,
  );

/** A category page's links (tags, page numbers, its own address) for the theme. `asked`: the page at hand. */
export function categoryView(
  cat: { id: string; name: string; description: string | null },
  asked: { locale: Locale; slug: string; page: number; tag: string | undefined },
  total: number,
  tags: readonly { name: string; slug: string }[],
) {
  const { locale, slug, page, tag } = asked;
  const at = (n: number, t?: string) =>
    href(locale, ["category", slug, ...(n > 1 ? [String(n)] : [])]) +
    (t ? `?tag=${encodeURIComponent(t)}` : "");
  const count = Math.ceil(total / CATEGORY_PAGE_SIZE);
  const view = {
    tags: tags.map((t) => ({ name: t.name, href: at(1, t.slug), active: t.slug === tag })),
    pages: windowOf(count, page).map((n) => ({ n, href: at(n, tag), current: n === page })),
    ...(page > 1 && { newerHref: at(page - 1, tag) }),
    ...(page < count && { olderHref: at(page + 1, tag) }),
  };
  const category = { id: cat.id, name: cat.name, url: at(1), description: cat.description };
  return { view, category, path: at(page) };
}

/** Page 1 at `/{locale}/category/{slug}/`, page n at `.../{n}/`; `?tag=<slug>` keeps one tag. */
export async function categoryPage(c: C, locale: Locale, slug: string, page: number) {
  const deps = c.get("deps");
  const cat = await findCategory(deps, locale, slug);
  if (!cat) return null;
  const tag = tagParam(c.req.query("tag"));
  const filter = { categoryId: cat.id, ...(tag && { tagSlug: tag }) };
  const offset = (page - 1) * CATEGORY_PAGE_SIZE;
  // The number and the tags need every post of the category, and are the same on all its pages: kept (ADR 0111).
  const keep = keepReads(c);
  const name = (what: string) => JSON.stringify([what, cat.id, locale, tag]);
  const [live, rows, slugs, total, tags] = await Promise.all([
    loadSite(c, locale),
    listLiveCards(deps, locale, { ...filter, limit: CATEGORY_PAGE_SIZE, offset }),
    listLiveSlugs(deps, "category", cat.id),
    // Not for 0: a made-up tag must not fill the store.
    keep(
      name("category-count"),
      () => countLiveCards(deps, locale, filter),
      (n) => n > 0,
    ),
    keep(JSON.stringify(["category-tags", cat.id, locale]), () => listCategoryTags(deps, locale, cat.id)),
  ]);
  // An unknown tag is a 404, so odd values cannot fill the cache or cost more queries.
  if (!live.localeOk || (page > 1 && rows.length === 0) || (tag && !tags.some((t) => t.slug === tag)))
    return null;
  const { view, category, path } = categoryView(cat, { locale, slug, page, tag }, total, tags);
  const seo: Seo = {
    title: cat.name,
    path,
    noindex: Boolean(tag),
    alternates: page === 1 && !tag ? alternates(slugs, live, ["category"]) : [],
    ...(cat.description && { description: cat.description }),
  };
  const data = () => ({ site: live.site, data: categoryRouteData(live.site, category, rows, total, view) });
  return drawPage(live, seo, "category", data, log(c));
}
