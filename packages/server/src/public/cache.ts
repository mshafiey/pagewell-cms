import type { Platform } from "@pagewell/core/ports";
import { type KeepRead, type PublicDeps, readSiteVersion } from "@pagewell/core/public";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { PublicEnv } from "../env.js";

/** Browsers ask again every time (the version read makes that cheap); only the page cache keeps a copy. */
export const BROWSER_CACHE = "public, max-age=0, must-revalidate";
/** A permanent redirect inside the site: browsers keep it for minutes only, as the owner can undo it. */
export const MOVED_CACHE = "public, max-age=300";
/** Old versions are asked for only while the database refuses reads, so a day is mostly a size limit. */
const STORED_SECONDS = 86400;
const STORED_TTL = `public, max-age=${STORED_SECONDS}`;

/** The `?tag=` of a category page: a plain slug or nothing. The page and its cache key both use this. */
export const tagParam = (raw: string | null | undefined) =>
  raw && /^[\p{L}\p{N}_-]{1,80}$/u.test(raw) ? raw : undefined;

/** The search page depends on `?q=`: it is never stored. */
const SEARCH = /\/search\/$/;

/** An address in the store. The site's origin is in it, as Cloudflare shares one store among all Workers of a zone. */
const storeKey = (origin: string, folder: `v${number}` | "last", rest: string) =>
  new Request(`https://page-cache.local/${encodeURIComponent(origin)}/${folder}${rest}`);

const stored = (body: string) => new Response(body, { headers: { "cache-control": STORED_TTL } });

type Store = { platform: Pick<Platform, "cache" | "background">; deps: Pick<PublicDeps, "db" | "log"> };

/** Keeps small answers beside the pages of `origin`, by site version: a change to the published site makes all of them old. */
export function keepReadsOf({ platform, deps }: Store, origin: string): KeepRead {
  const { cache, background } = platform;
  let version: Promise<number> | undefined;
  return async <T>(name: string, read: () => Promise<T>, worth?: (answer: T) => boolean): Promise<T> => {
    // Read before the data: an answer made during a change is kept under the old version at most.
    version ??= readSiteVersion(deps);
    // No page address holds `?read=`: a stored page never has this key.
    const key = storeKey(origin, `v${await version}`, `/?read=${encodeURIComponent(name)}`);
    const hit = await cache.match(key);
    if (hit) return (await hit.json()) as T;
    const answer = await read();
    if (worth && !worth(answer)) return answer;
    background.run(
      cache
        .put(key, stored(JSON.stringify(answer)))
        .catch((e: unknown) => deps.log.warn("count cache put failed", { error: e })),
    );
    return answer;
  };
}

export const keepReads = (c: Context<PublicEnv>): KeepRead =>
  keepReadsOf({ platform: c.env.platform, deps: c.get("deps") }, c.get("siteOrigin"));

type PageContext = Context<PublicEnv>;

/** What `last/<address>` holds: the time it was written and a value. */
const noteLast = (c: PageContext, value: string) => stored(`${c.get("deps").clock.now()} ${value}`);

/** The value of `last/<address>`, if it is at most a day old: not every store forgets old entries (Node). */
async function lastOf(c: PageContext, address: string): Promise<string | undefined> {
  const note = await c.env.platform.cache.match(storeKey(c.get("siteOrigin"), "last", address));
  const [at = "", value] = (await note?.text())?.split(" ") ?? [];
  const age = Date.parse(c.get("deps").clock.now()) - Date.parse(at);
  return age <= STORED_SECONDS * 1000 ? value : undefined;
}

/** Remembers where `/` leads, for the time the database refuses reads. Written again only when it changed or ran out. */
export function rememberHome(c: Context<PublicEnv>, to: string): void {
  const { cache, background } = c.env.platform;
  const key = storeKey(c.get("siteOrigin"), "last", "/");
  const remember = async () => {
    if ((await lastOf(c, "/")) !== to) await cache.put(key, noteLast(c, to));
  };
  background.run(
    remember().catch((e: unknown) => c.get("deps").log.warn("page cache put failed", { error: e })),
  );
}

/**
 * The newest stored copy of an address, whatever the site version: for when the database refuses reads (ADR 0111).
 * The value of `last/<address>` is the version it was stored under; for `/` it is the address it leads to.
 */
async function lastCopy(c: Context<PublicEnv>, address: string): Promise<Response | undefined> {
  const { cache } = c.env.platform;
  const origin = c.get("siteOrigin");
  const last = await lastOf(c, address);
  if (!last) return undefined;
  const headers = { "cache-control": "no-store", "x-cache": "stale" };
  if (address === "/") return new Response(null, { status: 302, headers: { ...headers, location: last } });
  const copy = await cache.match(storeKey(origin, `v${Number(last)}`, address));
  if (!copy) return undefined;
  const res = new Response(c.req.method === "HEAD" ? null : copy.body, copy);
  for (const [name, value] of Object.entries(headers)) res.headers.set(name, value);
  return res;
}

function storePage(c: Context<PublicEnv>, version: number, address: string): void {
  const { cache, background } = c.env.platform;
  const origin = c.get("siteOrigin");
  const copy = new Response(c.res.clone().body, c.res);
  copy.headers.delete("set-cookie");
  copy.headers.set("cache-control", STORED_TTL);
  // The page first: `last` never names a copy that is not there yet.
  const store = async () => {
    await cache.put(storeKey(origin, `v${version}`, address), copy);
    await cache.put(storeKey(origin, "last", address), noteLast(c, String(version)));
  };
  background.run(
    store().catch((e: unknown) => c.get("deps").log.warn("page cache put failed", { error: e })),
  );
}

/** The path, with `?tag=` on a category: nothing else in an address changes a page. */
function addressOf(c: Context<PublicEnv>): string {
  const url = new URL(c.req.url);
  const tag = url.pathname.includes("/category/") ? tagParam(url.searchParams.get("tag")) : undefined;
  return `${url.pathname}${tag ? `?tag=${encodeURIComponent(tag)}` : ""}`;
}

/**
 * Live pages kept by site + version + path. One query per request: a hit returns the stored page
 * with no other work, a miss draws it and stores it after the answer is sent. Any change to the
 * published site bumps the version, so an old page is served only when the database gives no answer: then the last
 * known copy is better than an error. The configured site origin is in the key, as
 * Cloudflare shares one store among all Workers of a zone. Absolute links come from it too, never from the `Host`
 * header, so one key serves every host name. Query strings never change a page (except `?tag=` on a category), so
 * they do not split the cache. Pages and 404 pages are stored; redirects and `no-store` answers never. A list a
 * visitor narrowed never comes here (`chosenLists`).
 */
export const pageCache = createMiddleware<PublicEnv>(async (c, next) => {
  if ((c.req.method !== "GET" && c.req.method !== "HEAD") || SEARCH.test(c.req.path)) return next();
  const address = addressOf(c);
  let version: number;
  try {
    version = await readSiteVersion(c.get("deps"));
  } catch (error) {
    const last = await lastCopy(c, address);
    if (!last) throw error;
    c.get("deps").log.warn("the database gives no answer: served the last known page", { error });
    return last;
  }
  const hit = await c.env.platform.cache.match(storeKey(c.get("siteOrigin"), `v${version}`, address));
  if (hit) {
    const res = new Response(c.req.method === "HEAD" ? null : hit.body, hit);
    res.headers.set("cache-control", BROWSER_CACHE);
    res.headers.set("x-cache", "hit");
    return res;
  }
  await next();
  if (c.res.status >= 500) {
    const last = await lastCopy(c, address);
    // Emptied first: Hono would copy the headers of the error onto the page.
    if (last) {
      c.res = undefined;
      c.res = last;
    }
    return;
  }
  const storable = c.res.status === 200 || c.res.status === 404;
  if (!storable || c.req.method !== "GET" || c.res.headers.get("cache-control") === "no-store") return;
  storePage(c, version, address);
});
