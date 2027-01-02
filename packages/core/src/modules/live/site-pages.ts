import {
  type CardRow,
  FEATURED_POSTS,
  href,
  isDrawn,
  listsData,
  mark,
  markPhoto,
  type PageInput,
  pageData,
  postData,
  postsWanted,
  renderRichText,
  type SiteView,
  sectionsData,
  showList,
  siteBase,
} from "@pagewell/render";
import { type Block, isListBlock, type RichTextDoc, SITE_DATA_POSTS, type SiteData } from "@pagewell/schemas";
import type { Logger } from "../../logger.js";
import { pluginBlockData } from "./block-data.js";
import { allLiveLists } from "./lists.repo.js";
import { countLiveCards, listLiveCards } from "./live.cards.js";
import type { ReadDeps } from "./live.rules.js";
import { listLivePages, listTagNames } from "./live.site.js";
import { pageBlocks } from "./page-doc.js";
import { targetHrefs } from "./site-links.js";
import { buildSiteView, loadMedia, type SiteOptions, type SiteRows } from "./site-view.js";

// What a page's sections show besides their own words, read from published rows: lists with their
// photos and links, and the newest posts. Then the page's site data, ready for `renderPage`.

/**
 * The lists the page shows, with their photos and links: one query each for lists, photos and the
 * slugs of the content they link to. `more`: lists to load besides those of the sections.
 */
export async function withLists(
  deps: ReadDeps,
  site: SiteView,
  rows: SiteRows,
  blocks: readonly Block[],
  more: readonly string[] = [],
): Promise<SiteView> {
  const own = blocks.flatMap((b) => (isListBlock(b) && isDrawn(site, b) ? [b.data.listId] : []));
  const ids = [...new Set([...own, ...more])];
  if (ids.length === 0) return site;
  const { ctx, categories, settings } = site;
  const { locale } = ctx;
  const lists = await rows.lists(ids);
  const entries = lists.flatMap((l) => l.data.entries.filter((e) => !e.hidden));
  const [hrefOf, photos] = await Promise.all([
    targetHrefs(
      deps,
      locale,
      entries.flatMap((e) => (e.target ? [e.target] : [])),
      categories,
      rows.pageSlugs,
    ),
    loadMedia(
      deps,
      locale,
      entries.flatMap((e) => (e.mediaId ? [e.mediaId] : [])),
    ),
  ]);
  const media = { ...ctx.media, ...photos };
  const pick = ctx.pick && { mark, photo: (id: string, at: string) => markPhoto(id, at, media) };
  const options = { locale, defaultLocale: settings.defaultLocale, hrefOf, ...(pick && { pick }) };
  const shown = Object.fromEntries(lists.map((l) => [l.id, showList(l.id, l.data, options)]));
  return { ...site, ctx: { ...ctx, media, lists: shown } };
}

/**
 * The newest posts the page's post sections need: one query per key asked
 * (a category id, `""` = all, `FEATURED_POSTS` = the featured ones).
 */
export async function newestPosts(
  deps: ReadDeps,
  site: SiteView,
  blocks: readonly Block[],
): Promise<Map<string, CardRow[]>> {
  const need = [...postsWanted(site, blocks)];
  const { locale } = site.ctx;
  const lists = await Promise.all(
    need.map(([key, limit]) => {
      const filter = key === FEATURED_POSTS ? { featured: true } : key ? { categoryId: key } : {};
      return listLiveCards(deps, locale, { ...filter, limit });
    }),
  );
  return new Map(need.map(([key], i) => [key, lists[i] ?? []]));
}

/** A page's site data with everything its sections show (the public page and the preview). */
export async function livePageData(
  deps: ReadDeps & { log?: Logger },
  site: SiteView,
  rows: SiteRows,
  page: PageInput,
) {
  const [withData, newest, loaded] = await Promise.all([
    withLists(deps, site, rows, page.blocks),
    newestPosts(deps, site, page.blocks),
    pluginBlockData(deps, site, page.blocks),
  ]);
  return { site: withData, data: pageData(withData, page, newest, loaded) };
}

type PageRow = Awaited<ReturnType<typeof listLivePages>>[number];

async function pagesData(deps: ReadDeps, site: SiteView, rows: readonly PageRow[], lists: SiteData["lists"]) {
  const { locale } = site.ctx;
  const parsed = rows.map((p) => ({ ...p, ...pageBlocks(p.blocks ?? []) }));
  const media = await loadMedia(
    deps,
    locale,
    parsed.flatMap((p) => p.mediaIds),
  );
  const richText = (doc: RichTextDoc) => renderRichText(doc, { media });
  return parsed.map((p) => ({
    id: p.id,
    url: p.isHome ? href(locale) : href(locale, [p.slug]),
    title: p.title,
    isHome: p.isHome,
    ...(p.seoTitle && { seoTitle: p.seoTitle }),
    ...(p.seoDescription && { seoDescription: p.seoDescription }),
    sections: sectionsData(p.blocks, { media, lists, richText }),
  }));
}

/**
 * The whole site in one language as plain data, for the owner's AI and the admin. Published rows only.
 * The shared part plus pages, posts, their count, tags, lists and the photos of the sections.
 */
export async function buildSiteData(
  deps: ReadDeps,
  asked: SiteData["locale"] | undefined,
  rows: SiteRows,
  options: SiteOptions,
): Promise<SiteData> {
  const { site } = await buildSiteView(deps, asked, rows, options);
  const { locale } = site.ctx;
  const [pageRows, cardRows, postCount, tagRows, listRows] = await Promise.all([
    listLivePages(deps, locale),
    listLiveCards(deps, locale, { limit: SITE_DATA_POSTS }),
    countLiveCards(deps, locale, {}),
    listTagNames(deps, locale),
    allLiveLists(deps),
  ]);
  const lists = listsData(
    listRows.map((r) => ({ id: r.id, data: r.data })),
    locale,
    site.settings.defaultLocale,
  );
  const pages = await pagesData(deps, site, pageRows, lists);
  const base = siteBase(site);
  return {
    ...base,
    routes: [
      ...pages.map((p) => ({
        path: p.url,
        type: p.isHome ? ("home" as const) : ("page" as const),
        id: p.id,
      })),
      ...cardRows.map((c) => ({ path: href(locale, [c.slug]), type: "post" as const, id: c.id })),
      ...base.categories.map((c) => ({ path: c.url, type: "category" as const, id: c.id })),
      { path: href(locale, ["search"]), type: "search" as const },
    ],
    pages,
    posts: cardRows.map((r) => postData(site, r)),
    postCount,
    tags: tagRows.map((t) => ({ id: t.id, name: t.name })),
    lists,
  };
}
