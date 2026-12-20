import {
  findLiveItemList,
  findLiveItemPage,
  type ItemPageEntry,
  type ItemPageView,
} from "@pagewell/core/public";
import {
  href,
  itemListRouteData,
  itemRouteData,
  type LiveTheme,
  type Seo,
  STARTER_LIVE,
  viewMediaIds,
} from "@pagewell/render";
import type { Locale, Settings } from "@pagewell/schemas";
import type { Context } from "hono";
import type { PublicEnv } from "../env.js";
import { drawPage } from "./draw.js";
import { windowOf } from "./pages.js";
import { type LiveSite, loadSite, settingsOf } from "./site.js";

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

/** Draws a found item. Separate from the read, so a later preview can draw a draft the same way. */
export async function drawItem(
  c: C,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  { item, view }: ItemPageView,
) {
  const media = viewMediaIds([view.data, view.image && { mediaId: view.image }]);
  const live = await loadSite(c, locale, media, settings);
  if (!live.localeOk) return null;
  const path = href(locale, [entry.page.base, item.slug]);
  const image = view.image ? live.site.ctx.media[view.image]?.url : undefined;
  const seo: Seo = {
    title: view.title,
    path,
    type: "article",
    publishedAt: item.publishedAt,
    alternates: alternatesOf(settings, entry, locale, item.slug),
    ...(view.description && { description: view.description }),
    ...(image && { image }),
  };
  const shown = { url: path, data: view.data, title: view.title };
  const data = () => ({ site: live.site, data: itemRouteData(live.site, shown) });
  return drawPage(themed(live, entry), seo, `item-${entry.page.base}`, data, c.get("deps").log);
}

/** `/<locale>/<base>/<slug>/`: a published item while its plugin is on. */
export async function itemPage(c: C, entry: ItemPageEntry, locale: Locale, slug: string) {
  const { settings } = await settingsOf(c);
  const found = await findLiveItemPage(c.get("deps"), settings, entry, locale, slug);
  return found && drawItem(c, settings, entry, locale, found);
}

/** `/<locale>/<base>/` and page n at `/<locale>/<base>/<n>/`. */
export async function itemListPage(c: C, entry: ItemPageEntry, locale: Locale, n: number) {
  const { settings } = await settingsOf(c);
  const found = await findLiveItemList(c.get("deps"), settings, entry, locale, n);
  if (!found) return null;
  const { base } = entry.page;
  const live = await loadSite(c, locale, viewMediaIds(found.cards.map((card) => card.data)), settings);
  if (!live.localeOk) return null;
  const at = (k: number) => href(locale, [base, ...(k > 1 ? [String(k)] : [])]);
  const count = Math.ceil(found.total / found.perPage);
  const pager = {
    pages: windowOf(count, n).map((k) => ({ n: k, href: at(k), current: k === n })),
    ...(n > 1 && { newerHref: at(n - 1) }),
    ...(n < count && { olderHref: at(n + 1) }),
  };
  const alternates = n === 1 ? settings.locales.map((l) => ({ locale: l, path: href(l, [base]) })) : [];
  const seo: Seo = { title: found.title, path: at(n), alternates };
  const items = found.cards.map((card) => ({ url: href(locale, [base, card.slug]), data: card.data }));
  const list = { title: found.title, url: at(1) };
  const data = () => ({
    site: live.site,
    data: itemListRouteData(live.site, list, items, found.total, pager),
  });
  return drawPage(themed(live, entry), seo, `items-${base}`, data, c.get("deps").log);
}
