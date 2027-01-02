import { type Deps, previewPageAt, previewRows } from "@pagewell/core";
import type { PluginRegistry } from "@pagewell/core/plugins";
import {
  buildSiteView,
  countLiveCards,
  findCategory,
  findLiveItemList,
  findLiveItemPage,
  findLivePost,
  type ItemPageEntry,
  itemPages,
  type LivePost,
  listCategoryTags,
  listLiveCards,
  listLiveSlugs,
  listParams,
  livePageData,
  loadStoredSettings,
  pageBlocks,
} from "@pagewell/core/public";
import { categoryRouteData, href, type PageKind, postRouteData, type Seo, siteBase } from "@pagewell/render";
import type { Locale, Settings, Theme } from "@pagewell/schemas";
import { tagParam } from "../public/cache.js";
import { drawWith, type RouteData } from "../public/draw.js";
import { itemDrawing, itemListDrawing, type SiteLoader } from "../public/item-pages.js";
import { alternates, CATEGORY_PAGE_SIZE, categoryView } from "../public/pages.js";
import type { LiveSite } from "../public/site.js";
import { asLive, rowsOf } from "./preview.js";
import { readable } from "./preview-links.js";

// The private theme preview: any page of the site drawn with a theme draft and the site preview (changed pages,
// menus, texts and lists on top of the live ones). Posts, categories and plugin items are the live ones: they are
// not in the site preview. Only callers that checked who may see drafts reach it (the signed link, the AI's tool).

type Address = { locale: Locale; parts: string[]; query: URLSearchParams };
type Drawing = {
  live: Pick<LiveSite, "site" | "theme">;
  seo: Seo;
  kind: PageKind;
  data: () => Promise<RouteData> | RouteData;
};
type Call = { deps: Deps; theme: Theme; settings: Settings; at: Address };

const PAGE_N = /^[1-9][0-9]{0,2}$/;

/** The parts of an address; a language the site does not have shows the main one. */
function addressOf(address: string, settings: Settings): Address {
  const url = new URL(address, "https://preview.invalid");
  const [first, ...parts] = url.pathname.split("/").filter(Boolean).map(readable);
  const locale = settings.locales.find((l) => l === first) ?? settings.defaultLocale;
  return { locale, parts, query: url.searchParams };
}

/** The site of the preview with the photos a page shows. `pageId`: the page of the preview it loads too. */
async function siteWith({ deps, theme, at }: Call, media: readonly string[], pageId = "front") {
  const preview = await previewRows(deps, { page: pageId, locale: at.locale });
  const { blocks, mediaIds } = pageBlocks(preview.page?.blocks ?? []);
  const rows = rowsOf(preview);
  const extraMedia = [...media, ...mediaIds];
  const { site, localeOk } = await buildSiteView(deps, at.locale, rows, { origin: "", extraMedia });
  return { site, localeOk, rows, theme: asLive(theme), page: preview.page, blocks };
}

const loaderOf =
  (call: Call): SiteLoader =>
  (media) =>
    siteWith(call, media);

async function categoryDrawing(call: Call, slug: string, page: number): Promise<Drawing | null> {
  const { deps, at } = call;
  const { locale } = at;
  const cat = await findCategory(deps, locale, slug);
  if (!cat) return null;
  const tag = tagParam(at.query.get("tag"));
  const filter = { categoryId: cat.id, ...(tag && { tagSlug: tag }) };
  const offset = (page - 1) * CATEGORY_PAGE_SIZE;
  const [live, rows, slugs, total, tags] = await Promise.all([
    siteWith(call, []),
    listLiveCards(deps, locale, { ...filter, limit: CATEGORY_PAGE_SIZE, offset }),
    listLiveSlugs(deps, "category", cat.id),
    countLiveCards(deps, locale, filter),
    listCategoryTags(deps, locale, cat.id),
  ]);
  if (page > 1 && rows.length === 0) return null;
  const { view, category, path } = categoryView(cat, { locale, slug, page, tag }, total, tags);
  const seo: Seo = { title: cat.name, path, alternates: alternates(slugs, live, ["category"]) };
  const data = () => ({ site: live.site, data: categoryRouteData(live.site, category, rows, total, view) });
  return { live, seo, kind: "category", data };
}

/** A list or an item of a plugin that is on; null when there is none, e.g. as the plugin is off. */
async function pluginDrawing(call: Call, entry: ItemPageEntry, slug?: string): Promise<Drawing | null> {
  const { deps, settings, at } = call;
  const n = slug === undefined ? 1 : Number(PAGE_N.exec(slug)?.[0] ?? 0);
  if (n > 0) {
    const list = await findLiveItemList(deps, settings, entry, at.locale, n, listParams(entry, at.query));
    if (list) return itemListDrawing(loaderOf(call), settings, entry, at.locale, n, list);
  }
  const found = slug && (await findLiveItemPage(deps, settings, entry, at.locale, slug));
  return found ? itemDrawing(loaderOf(call), settings, entry, at.locale, found) : null;
}

async function postDrawing(call: Call, post: LivePost, path: string): Promise<Drawing> {
  const [live, slugs] = await Promise.all([siteWith(call, []), listLiveSlugs(call.deps, "post", post.id)]);
  const seo: Seo = { title: live.site.ctx.site.name, path, alternates: alternates(slugs, live) };
  const data = () => ({ site: live.site, data: postRouteData(live.site, post, { tags: [], cards: [] }) });
  return { live, seo, kind: "post", data };
}

/** The front page (no `slug`) or a page of the preview; null when there is none. */
async function pageDrawing(call: Call, slug: string | undefined, path: string): Promise<Drawing | null> {
  const { deps, at } = call;
  const pageId = slug ? await previewPageAt(deps, at.locale, slug) : "front";
  if (!pageId) return null;
  const live = await siteWith(call, [], pageId);
  const own = live.page;
  if (slug && !own) return null;
  const isHome = !slug || own?.isHome === true;
  const slugs = own && !isHome ? await listLiveSlugs(deps, "page", own.id) : [];
  const seo: Seo = {
    title: own?.title || live.site.ctx.site.name,
    path,
    alternates: alternates(slugs, live),
  };
  const url = href(at.locale, isHome || !own ? [] : [own.slug]);
  const page = { id: own?.id ?? "front", title: own?.title ?? "", url, isHome, blocks: live.blocks };
  const data = () => livePageData(deps, live.site, live.rows, page);
  return { live, seo, kind: isHome ? "home" : "page", data };
}

/** What the address shows, in the order of the public routes; null: nothing. */
async function findDrawing(call: Call, plugins: PluginRegistry, path: string): Promise<Drawing | null> {
  const [first, second, third] = call.at.parts;
  if (first === "category" && second)
    return !third || PAGE_N.test(third) ? categoryDrawing(call, second, Number(third ?? 1)) : null;
  if (third) return null;
  const entry = itemPages(plugins).find((e) => e.page.base === first);
  const drawn = entry ? await pluginDrawing(call, entry, second) : null;
  if (drawn || second) return drawn;
  const post = first ? await findLivePost(call.deps, call.at.locale, first) : undefined;
  return post ? postDrawing(call, post, path) : pageDrawing(call, first, path);
}

/** The page at `address` (a path, with the query of a category's tag or a list's choice) drawn with `theme`. */
export async function drawThemePage(
  deps: Deps,
  theme: Theme,
  address: string,
  plugins: PluginRegistry = [],
): Promise<string> {
  const { settings } = await loadStoredSettings(deps);
  const call = { deps, theme, settings, at: addressOf(address, settings) };
  const path = address.split(/[?#]/)[0] ?? "/";
  const found = await findDrawing(call, plugins, path);
  if (found) {
    const look = found.live.theme ?? asLive(theme);
    return drawWith(look, await found.data(), { ...found.seo, noindex: true }, found.kind);
  }
  const { site, theme: look } = await siteWith(call, []);
  const seo: Seo = { title: site.ctx.site.name, path, noindex: true };
  return drawWith(look, { site, data: { ...siteBase(site), path } }, seo, "not-found");
}
