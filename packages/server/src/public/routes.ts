import {
  findLiveHomePage,
  ITEM_LIST_MAX_PAGE,
  type ItemPageEntry,
  itemPages,
  lookupRedirect,
  type PluginRegistry,
} from "@pagewell/core/public";
import { href } from "@pagewell/render";
import { type Locale, LocaleSchema } from "@pagewell/schemas";
import { type Context, Hono, type Next } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { PublicEnv } from "../env.js";
import { clientIp } from "../internal/rate-limit.js";
import { BROWSER_CACHE, MOVED_CACHE, pageCache, rememberHome } from "./cache.js";
import { onError, withDeps } from "./context.js";
import { llmsTxt, localeFeed, robotsTxt, sitemapIndex } from "./feed-routes.js";
import { pageHeaders } from "./headers.js";
import { chosenLists, itemListPage, itemPage } from "./item-pages.js";
import { categoryPage, homePage, slugPage } from "./pages.js";
import { notFoundPage, searchPage } from "./search.js";
import { settingsOf } from "./site.js";

// Live HTML pages and feeds. Every page is drawn from published rows and kept in the page cache.

type C = Context<PublicEnv>;

/** Every language Pagewell knows, for the routes; the page itself checks the languages of the site. */
const ANY = LocaleSchema.options.join("|");
const L = `{${ANY}}`;
const FEED_FILE = new RegExp(`^(?:robots\\.txt|llms\\.txt|sitemap\\.xml|(?:sitemap|rss)-(?:${ANY})\\.xml)$`);
const LOCALE_PATH = new RegExp(`^/(${ANY})/`);
const LANG_COOKIE = "pw_lang";
const YEAR_SECONDS = 31_536_000;
const NOT_FOUND = { "cache-control": "no-store" };

/** A file-like address that is not a feed (`/wp-login.php`, `/backups/x.json`): 404 before any query. */
async function fileGuard(c: C, next: Next) {
  const last = c.req.path.split("/").pop() ?? "";
  if (last.includes(".") && !FEED_FILE.test(last)) return c.text("Not found", 404, NOT_FOUND);
  await next();
}

/**
 * The same address with its missing trailing slash, only when it stays on this site: `//host/x` or
 * `/\host/x` would otherwise become a redirect to another host.
 */
function slashTarget(c: C): string | null {
  const path = c.req.path;
  if (path.endsWith("/") || path.split("/").pop()?.includes(".")) return null;
  const here = new URL(c.req.url);
  const target = new URL(`${path}/`, here.origin);
  return target.origin === here.origin && !/^\/[/\\]/.test(path) ? target.pathname + here.search : null;
}

/** Not a page: a stored redirect, the missing trailing slash, `/en/home/`, or the 404 page. Counted first: a miss costs queries. */
async function missing(c: C) {
  const { success } = await c.env.platform.rateLimit.limit("public", clientIp(c));
  if (!success) return c.text("Not found", 404, NOT_FOUND);
  const found = await lookupRedirect(c.get("deps"), c.req.path);
  if (found) return c.redirect(found.to, found.status as 301 | 302);
  const locale = LOCALE_PATH.exec(c.req.path)?.[1] as Locale | undefined;
  // A guess people and old links make for the home page; a real page or redirect of this address won above.
  const home = locale && c.req.path === `${href(locale)}home/` ? href(locale) : null;
  const moved = slashTarget(c) ?? home;
  if (moved) return c.body(null, 301, { location: moved, "cache-control": MOVED_CACHE });
  return c.html(await notFoundPage(c, locale), 404, { "cache-control": BROWSER_CACHE });
}

/**
 * The language the visitor picked (cookie), else the first one their browser asks for, else the main
 * one. A browser is not sent to a language without a Home page while another language has one.
 */
async function preferredLocale(c: C, locales: readonly Locale[], fallback: Locale): Promise<Locale> {
  const saved = getCookie(c, LANG_COOKIE) as Locale | undefined;
  if (saved && locales.includes(saved)) return saved;
  const asked = (c.req.header("accept-language") ?? "")
    .split(",")
    .map((part) => part.trim().split(/[-;]/)[0]?.toLowerCase() ?? "");
  const homes = (await findLiveHomePage(c.get("deps"))).map((h) => h.locale);
  const ready = locales.filter((l) => homes.length === 0 || homes.includes(l));
  return (asked.find((l) => ready.includes(l as Locale)) as Locale | undefined) ?? fallback;
}

/** Only a path on this site: `//host`, `/\host` and tab or newline tricks would leave it. */
export function safeNext(next: string | undefined, origin: string, fallback: string): string {
  const odd = [...(next ?? "")].some(
    (ch) => ch === "\\" || ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127,
  );
  if (!next || odd || !next.startsWith("/") || next.startsWith("//")) return fallback;
  const url = new URL(next, origin);
  return url.origin === origin ? url.pathname + url.search : fallback;
}

async function langSwitch(c: C) {
  const { settings } = await settingsOf(c);
  const asked = c.req.param("locale") as Locale;
  if (!settings.locales.includes(asked)) return c.notFound();
  const here = new URL(c.req.url);
  setCookie(c, LANG_COOKIE, asked, {
    maxAge: YEAR_SECONDS,
    httpOnly: true,
    sameSite: "Lax",
    // The configured origin: behind a proxy the request itself comes in as plain http.
    secure: c.get("siteOrigin").startsWith("https://"),
    path: "/",
  });
  c.header("cache-control", "no-store");
  return c.redirect(safeNext(c.req.query("next"), here.origin, href(asked)), 302);
}

/** The drawn page, the 404 page for `null`, or a ready answer (a redirect) as it is. */
const page = (c: C, made: string | Response | null) => {
  if (made === null) return c.notFound();
  return typeof made === "string" ? c.html(made, 200, { "cache-control": BROWSER_CACHE }) : made;
};
const localeOf = (c: C) => c.req.param("locale") as Locale;
/** Page n (2 and up) of an item list; the core bound (`ITEM_LIST_MAX_PAGE`) is checked with the number. */
const PAGE_N = /^[1-9][0-9]{0,5}$/;
const listPageOf = (slug: string) => {
  const n = PAGE_N.test(slug) ? Number(slug) : 0;
  return n >= 2 && n <= ITEM_LIST_MAX_PAGE ? n : 0;
};

/**
 * A plugin content type's pages (ADR 0042). The list wins over a core page of the same slug while
 * the plugin is on; off, the address is the core page again. `/<base>/2/` is page 2 of the list,
 * else the item with that slug.
 */
function itemRoutes(app: Hono<PublicEnv>, entry: ItemPageEntry) {
  const { base, list } = entry.page;
  app.get(`/:locale${L}/${base}/`, async (c) => {
    const locale = localeOf(c);
    return page(c, (await itemListPage(c, entry, locale, 1)) ?? (await slugPage(c, locale, base)));
  });
  app.get(`/:locale${L}/${base}/:slug/`, async (c) => {
    const [locale, slug] = [localeOf(c), c.req.param("slug")];
    const n = list ? listPageOf(slug) : 0;
    const listed = n ? await itemListPage(c, entry, locale, n) : null;
    return page(c, listed ?? (await itemPage(c, entry, locale, slug)));
  });
}

const tooMany = (c: C) =>
  c.text("Too many requests", 429, { "retry-after": "60", "cache-control": "no-store" });

export function liveRoutes(csp: string, siteOrigin?: string, plugins: PluginRegistry = []): Hono<PublicEnv> {
  const app = new Hono<PublicEnv>({ strict: true });
  const isChosenList = chosenLists(plugins);
  app.use("*", pageHeaders(csp), fileGuard, withDeps(siteOrigin));
  // A narrowed list is drawn for each request, so it has the limit of the search page and no place in the store.
  app.use("*", async (c, next) => {
    if (!isChosenList(c.req.path, new URL(c.req.url).searchParams)) return pageCache(c, next);
    const { success } = await c.env.platform.rateLimit.limit("public", clientIp(c));
    return success ? next() : tooMany(c);
  });
  app.get("/", async (c) => {
    const { settings } = await settingsOf(c);
    const to = await preferredLocale(c, settings.locales, settings.defaultLocale);
    rememberHome(c, href(settings.defaultLocale));
    c.header("vary", "cookie, accept-language");
    c.header("cache-control", "no-store");
    return c.redirect(href(to), 302);
  });
  app.get(`/lang/:locale${L}`, langSwitch);
  app.get("/robots.txt", (c) => robotsTxt(c, plugins));
  app.get("/llms.txt", llmsTxt);
  app.get("/sitemap.xml", sitemapIndex);
  app.get(`/:file{(?:sitemap|rss)-(?:${ANY})\\.xml}`, (c) => localeFeed(c, plugins));
  app.get(`/:locale${L}/`, async (c) => page(c, await homePage(c, localeOf(c))));
  app.get(`/:locale${L}/category/:slug/`, async (c) =>
    page(c, await categoryPage(c, localeOf(c), c.req.param("slug"), 1)),
  );
  app.get(`/:locale${L}/category/:slug/:n{[2-9]|[1-9][0-9]{1,2}}/`, async (c) =>
    page(c, await categoryPage(c, localeOf(c), c.req.param("slug"), Number(c.req.param("n")))),
  );
  app.get(`/:locale${L}/search/`, async (c) => {
    const { success } = await c.env.platform.rateLimit.limit("public", clientIp(c));
    if (!success) return tooMany(c);
    const html = await searchPage(c, localeOf(c), plugins);
    return html === null ? c.notFound() : c.html(html, 200, { "cache-control": "no-store" });
  });
  for (const entry of itemPages(plugins)) itemRoutes(app, entry);
  app.get(`/:locale${L}/:slug/`, async (c) => page(c, await slugPage(c, localeOf(c), c.req.param("slug"))));
  app.notFound(missing);
  app.onError(onError);
  return app;
}
