import { itemPages, listLiveCards, listPublishedPages, type PluginRegistry } from "@pagewell/core/public";
import { href } from "@pagewell/render";
import { DEFAULT_AI_ACCESS, type Locale, type Settings } from "@pagewell/schemas";
import type { Context } from "hono";
import type { PublicEnv } from "../env.js";
import { BROWSER_CACHE } from "./cache.js";
import { buildLlms, buildRobots, buildRss, buildSitemap, buildSitemapIndex } from "./feeds.js";
import { openPages } from "./open-pages.js";
import { settingsOf } from "./site.js";

// robots.txt, llms.txt, the sitemaps and RSS. Kept in the page cache like pages (version + path).

type C = Context<PublicEnv>;
const RSS_ITEMS = 20;
const LLMS_PAGES = 200;
const LLMS_POSTS = 50;

const ok = (c: C, body: string, type: string) =>
  c.body(body, 200, { "content-type": `${type}; charset=utf-8`, "cache-control": BROWSER_CACHE });
const originOf = (c: C) => c.get("siteOrigin");
const nameIn = (settings: Settings, locale: Locale) =>
  settings.siteName.find((n) => n.locale === locale)?.name ?? "";

export async function robotsTxt(c: C, plugins: PluginRegistry = []) {
  const { settings } = await settingsOf(c);
  const narrowed = itemPages(plugins).flatMap(({ page: { base, list } }) =>
    list?.find ? [{ base, params: list.find.params }] : [],
  );
  return ok(c, buildRobots(originOf(c), settings.aiAccess ?? DEFAULT_AI_ACCESS, narrowed), "text/plain");
}

/** `/llms.txt`: the published pages and latest posts of every language, only while AI search is allowed. */
export async function llmsTxt(c: C) {
  const { settings } = await settingsOf(c);
  if (!(settings.aiAccess ?? DEFAULT_AI_ACCESS).search) return c.notFound();
  const deps = c.get("deps");
  const url = (locale: Locale, parts: string[]) => new URL(href(locale, parts), originOf(c)).href;
  const lists = await Promise.all(
    settings.locales.map(async (locale) => {
      const [pages, posts] = await Promise.all([
        listPublishedPages(deps, locale, {}, LLMS_PAGES),
        listLiveCards(deps, locale, { limit: LLMS_POSTS }),
      ]);
      return {
        pages: pages.map(({ title, summary, path }) => ({ title, summary, url: url(locale, path) })),
        posts: posts.map(({ title, summary, slug }) => ({ title, summary, url: url(locale, [slug]) })),
      };
    }),
  );
  const all = { pages: lists.flatMap((l) => l.pages), posts: lists.flatMap((l) => l.posts) };
  return ok(c, buildLlms(nameIn(settings, settings.defaultLocale), all), "text/plain");
}

export async function sitemapIndex(c: C) {
  const { settings } = await settingsOf(c);
  return ok(c, buildSitemapIndex(originOf(c), settings.locales), "application/xml");
}

/** `/sitemap-{locale}.xml` and `/rss-{locale}.xml`, for a language the site uses. */
export async function localeFeed(c: C, plugins: PluginRegistry = []) {
  const [kind, rest = ""] = (c.req.param("file") ?? "").split("-");
  const locale = rest.split(".")[0] as Locale;
  const { settings } = await settingsOf(c);
  if (!settings.locales.includes(locale)) return c.notFound();
  const deps = c.get("deps");
  const url = (parts: string[]) => new URL(href(locale, parts), originOf(c)).href;
  if (kind === "sitemap") {
    const pages = await openPages({ deps, origin: originOf(c), plugins, settings }, locale);
    return ok(c, buildSitemap(pages), "application/xml");
  }
  const rows = await listLiveCards(deps, locale, { limit: RSS_ITEMS });
  const items = rows.map((r) => ({ ...r, url: url([r.slug]) }));
  return ok(c, buildRss(originOf(c), locale, nameIn(settings, locale), items), "application/rss+xml");
}
