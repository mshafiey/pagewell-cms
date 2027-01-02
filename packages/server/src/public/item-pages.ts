import {
  closedForSearch,
  findLiveItemList,
  findLiveItemPage,
  type ItemListPage,
  type ItemPageEntry,
  type ItemPageView,
  itemPages,
  listParams,
  type PluginRegistry,
} from "@pagewell/core/public";
import {
  href,
  itemListRouteData,
  itemRouteData,
  type LiveTheme,
  type PluginFormView,
  pluginFormHtml,
  type RenderContext,
  type Seo,
  STARTER_LIVE,
  viewMediaIds,
} from "@pagewell/render";
import type { Locale, Settings } from "@pagewell/schemas";
import type { Context } from "hono";
import type { PublicEnv } from "../env.js";
import { keepReads } from "./cache.js";
import { drawPage } from "./draw.js";
import { windowOf } from "./pages.js";
import { type LiveSite, loadSite, settingsOf } from "./site.js";
import { withItemData } from "./structured-data.js";

// Public pages of plugin content types (ADR 0042): `/<locale>/<base>/<slug>/` and the list at
// `/<locale>/<base>/`. Published items only, through `@pagewell/core/public`. `null` = not found.

type C = Context<PublicEnv>;

/**
 * The theme with the page's templates: the theme's own `item-<base>.html` (and `items-<base>.html`)
 * wins over the plugin's, and the plugin's CSS comes first, so the theme can restyle it.
 */
function withItemParts(theme: LiveTheme, { page }: ItemPageEntry): LiveTheme {
  const files = {
    [`item-${page.base}.html`]: page.template,
    ...(page.list && { [`items-${page.base}.html`]: page.list.template }),
    ...theme.files,
    "theme.css": [page.css ?? "", theme.files["theme.css"] ?? ""].join("\n"),
  };
  return { files, updatedAt: `${theme.updatedAt}|item-${page.base}` };
}

/** The live site with the page's templates; a new site without a theme stays "under construction". */
const themed = (live: LiveSite, entry: ItemPageEntry): LiveSite => {
  const theme = live.theme ?? (live.site.settings.construction ? undefined : STARTER_LIVE);
  return { ...live, theme: theme && withItemParts(theme, entry) };
};

/** One item's address in each language: an item of every language has one in each site language. */
const alternatesOf = (settings: Settings, entry: ItemPageEntry, locale: Locale, slug: string) =>
  (entry.page.itemLocale === "main" ? settings.locales : [locale]).map((l) => ({
    locale: l,
    path: href(l, [entry.page.base, slug]),
  }));

/** The view's form, when it names one of the plugin's visitor forms and fits (ADR 0087). */
function drawnForm(entry: ItemPageEntry, form: PluginFormView, ctx: RenderContext): string | null {
  if (!entry.forms.includes(form.name)) return null;
  return pluginFormHtml(form, `/api/public/plugins/${entry.pluginId}/forms/${form.name}`, ctx);
}

/** The live site with the photos a page shows, loaded the way the serving app loads it. */
export type SiteLoader = (media: readonly string[]) => Promise<LiveSite>;

/**
 * What drawing a found item takes: the site with the page's templates, the SEO tags and the route data.
 * Separate from the read and the drawing, so a guest preview draws a draft item the same way.
 */
export async function itemDrawing(
  load: SiteLoader,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  { item, view }: ItemPageView,
) {
  const live = await load(viewMediaIds([view.data, view.image && { mediaId: view.image }]));
  if (!live.localeOk) return null;
  const path = href(locale, [entry.page.base, item.slug]);
  const photo = view.image ? live.site.ctx.media[view.image] : undefined;
  const image = photo?.share ?? photo?.url;
  const seo: Seo = {
    title: view.title,
    path,
    type: "article",
    publishedAt: item.publishedAt,
    alternates: alternatesOf(settings, entry, locale, item.slug),
    ...(view.description && { description: view.description }),
    ...(image && { image }),
  };
  const formHtml = view.form && drawnForm(entry, view.form, live.site.ctx);
  const shown = { url: path, data: view.data, title: view.title, ...(formHtml && { formHtml }) };
  const data = () => ({ site: live.site, data: itemRouteData(live.site, shown) });
  return { live: themed(live, entry), seo, kind: `item-${entry.page.base}` as const, data };
}

/** Draws a found item on the public site. */
export async function drawItem(
  c: C,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  found: ItemPageView,
  noindex = false,
) {
  const load: SiteLoader = (media) => loadSite(c, locale, media, settings);
  const d = await itemDrawing(load, settings, entry, locale, found);
  if (!d) return null;
  const { log } = c.get("deps");
  const seo = { ...d.seo, ...(noindex && { noindex }) };
  return drawPage(d.live, withItemData(d.live.site, seo, entry, found, log), d.kind, d.data, log);
}

/** Whether search engines may see the page. `unknown`: the plugin's check failed. */
async function searchState(c: C, settings: Settings, entry: ItemPageEntry, locale: Locale, slug: string) {
  const deps = c.get("deps");
  try {
    return (await closedForSearch(deps, settings, entry, locale, slug)).has(slug) ? "closed" : "open";
  } catch (error) {
    deps.log.error("cannot tell if a page is for search engines", { type: entry.type.id, error });
    return "unknown";
  }
}

/** `/<locale>/<base>/<slug>/`: a published item while its plugin is on. */
export async function itemPage(c: C, entry: ItemPageEntry, locale: Locale, slug: string) {
  const { settings } = await settingsOf(c);
  const found = await findLiveItemPage(c.get("deps"), settings, entry, locale, slug);
  if (!found) return null;
  const state = await searchState(c, settings, entry, locale, found.item.slug);
  const html = await drawItem(c, settings, entry, locale, found, state !== "open");
  // A failed check closes this one answer only: it is not kept.
  return html && state === "unknown" ? c.html(html, 200, { "cache-control": "no-store" }) : html;
}

/** `/<locale>/<base>/` or page n of it. */
const LIST_PATH = /^\/[^/]+\/([^/]+)\/(?:[1-9][0-9]*\/)?$/;

/**
 * Whether an address asks for a list with a visitor's choice (ADR 0106): such a page is never stored. `path` is the decoded one the
 * routes match on, or `/en/w%6Frks/` would be a list for them and not for the store.
 */
export function chosenLists(plugins: PluginRegistry): (path: string, query: URLSearchParams) => boolean {
  const lists = new Map(
    itemPages(plugins).flatMap((e) => (e.page.list?.find ? [[e.page.base, e] as const] : [])),
  );
  return (path, query) => {
    const entry = query.size > 0 ? lists.get(LIST_PATH.exec(path)?.[1] ?? "") : undefined;
    return entry !== undefined && Object.keys(listParams(entry, query)).length > 0;
  };
}

/** What drawing page `n` of a found list takes, as `itemDrawing` for one item: the theme preview draws it the same way. */
export async function itemListDrawing(
  load: SiteLoader,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  n: number,
  found: ItemListPage,
) {
  const live = await load(viewMediaIds([...found.cards.map((card) => card.data), found.find]));
  if (!live.localeOk) return null;
  const { base } = entry.page;
  const query = new URLSearchParams(found.chosen).toString();
  const keep = query && `?${query}`;
  const plain = (k: number) => href(locale, [base, ...(k > 1 ? [String(k)] : [])]);
  const at = (k: number) => `${plain(k)}${keep}`;
  const count = found.pages;
  const pager = {
    pages: windowOf(count, n).map((k) => ({ n: k, href: at(k), current: k === n })),
    ...(n > 1 && { newerHref: at(n - 1) }),
    ...(n < count && { olderHref: at(n + 1) }),
  };
  // Page 2 of one language is not page 2 of another, so the language switch goes to the first page of the choice.
  const alternates =
    n === 1 || keep ? settings.locales.map((l) => ({ locale: l, path: `${href(l, [base])}${keep}` })) : [];
  // A narrowed list repeats the plain one: search engines are sent there.
  const seo: Seo = {
    title: found.title,
    path: keep ? plain(1) : at(n),
    alternates,
    ...(keep && { noindex: true }),
  };
  const items = found.cards.map((card) => ({ url: href(locale, [base, card.slug]), data: card.data }));
  const list = { title: found.title, url: plain(1), ...(found.find && { find: found.find }) };
  const data = () => ({
    site: live.site,
    data: itemListRouteData(live.site, list, items, found.total, pager),
  });
  return { live: themed(live, entry), seo, kind: `items-${base}` as const, data };
}

/** `/<locale>/<base>/` and page n at `/<locale>/<base>/<n>/`. */
export async function itemListPage(c: C, entry: ItemPageEntry, locale: Locale, n: number) {
  const { settings } = await settingsOf(c);
  const asked = listParams(entry, new URL(c.req.url).searchParams);
  const found = await findLiveItemList(c.get("deps"), settings, entry, locale, n, asked, keepReads(c));
  if (!found) return null;
  const load: SiteLoader = (media) => loadSite(c, locale, media, settings);
  const d = await itemListDrawing(load, settings, entry, locale, n, found);
  if (!d) return null;
  const html = await drawPage(d.live, d.seo, d.kind, d.data, c.get("deps").log);
  return typeof html === "string" && Object.keys(asked).length > 0
    ? c.html(html, 200, { "cache-control": "no-store" })
    : html;
}
