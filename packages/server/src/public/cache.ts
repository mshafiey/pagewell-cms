import { readSiteVersion } from "@pagewell/core/public";
import { createMiddleware } from "hono/factory";
import type { PublicEnv } from "../env.js";

/** Browsers ask again every time (the version read makes that cheap); only the page cache keeps a copy. */
export const BROWSER_CACHE = "public, max-age=0, must-revalidate";
/** A permanent redirect inside the site: browsers keep it for minutes only, as the owner can undo it. */
export const MOVED_CACHE = "public, max-age=300";
/** Old versions are never asked for again, so a day is only a size limit. */
const STORED_TTL = "public, max-age=86400";

/** The `?tag=` of a category page: a plain slug or nothing. The page and its cache key both use this. */
export const tagParam = (raw: string | null | undefined) =>
  raw && /^[\p{L}\p{N}_-]{1,80}$/u.test(raw) ? raw : undefined;

/** The search page depends on `?q=`: it is never stored. */
const SEARCH = /\/search\/$/;

/**
 * Live pages kept by site + version + path. One query per request: a hit returns the stored page
 * with no other work, a miss draws it and stores it after the answer is sent. Any change to the
 * published site bumps the version, so an old page is never served. The configured site origin is in the key, as
 * Cloudflare shares one store among all Workers of a zone. Absolute links come from it too, never from the `Host`
 * header, so one key serves every host name. Query strings never change a page (except `?tag=` on a category), so
 * they do not split the cache. Pages and 404 pages are stored; redirects and `no-store` answers never. A list a
 * visitor narrowed never comes here (`chosenLists`).
 */
export const pageCache = createMiddleware<PublicEnv>(async (c, next) => {
  if ((c.req.method !== "GET" && c.req.method !== "HEAD") || SEARCH.test(c.req.path)) return next();
  const { cache, background } = c.env.platform;
  const version = await readSiteVersion(c.get("deps"));
  const url = new URL(c.req.url);
  const tag = url.pathname.includes("/category/") ? tagParam(url.searchParams.get("tag")) : undefined;
  const filter = tag ? `?tag=${encodeURIComponent(tag)}` : "";
  const site = encodeURIComponent(c.get("siteOrigin"));
  const key = new Request(`https://page-cache.local/${site}/v${version}${url.pathname}${filter}`);
  const hit = await cache.match(key);
  if (hit) {
    const res = new Response(c.req.method === "HEAD" ? null : hit.body, hit);
    res.headers.set("cache-control", BROWSER_CACHE);
    res.headers.set("x-cache", "hit");
    return res;
  }
  await next();
  const storable = c.res.status === 200 || c.res.status === 404;
  if (!storable || c.req.method !== "GET" || c.res.headers.get("cache-control") === "no-store") return;
  const copy = new Response(c.res.clone().body, c.res);
  copy.headers.delete("set-cookie");
  copy.headers.set("cache-control", STORED_TTL);
  background.run(
    cache.put(key, copy).catch((e: unknown) => c.get("deps").log.warn("page cache put failed", { error: e })),
  );
});
