import {
  AppError,
  type FeedRow,
  feedCursor,
  type ItemPageEntry,
  isPluginOn,
  itemLocaleFor,
  itemPageFilter,
  itemPages,
  listFeedItems,
  listFeedPages,
  listFeedPosts,
  listLiveMedia,
  type PluginRegistry,
} from "@pagewell/core/public";
import { href, mediaUrl } from "@pagewell/render";
import { type PublicFeedQuery, PublicFeedQuerySchema, type Settings } from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import type { PublicEnv } from "../env.js";
import { validate } from "../internal/validate.js";
import { apiRules } from "./api.js";
import { settingsOf } from "./site.js";

// `GET /api/public/feed` (ADR 0062): what the site has published, for another system to follow.
// Only what live pages show; three queries at most (settings, the rows, their photos).

type C = Context<PublicEnv>;
/** A row with its address parts. `hidden`: the plugin left the item out; its cursor still counts. */
type Listed = { row: FeedRow; parts: string[]; hidden?: boolean };

/** Plugin content types in the feed: their page has `feed` and their plugin is on. */
const feedEntries = (plugins: PluginRegistry, settings: Settings): ItemPageEntry[] =>
  itemPages(plugins).filter((e) => e.page.feed && isPluginOn(settings.plugins, e.pluginId));

async function listItems(c: C, settings: Settings, entry: ItemPageEntry, q: PublicFeedQuery, limit: number) {
  const at = itemLocaleFor(settings, entry, q.locale);
  const where = itemPageFilter(settings, entry);
  const rows = await listFeedItems(c.get("deps").db, entry.type, at, q, limit, where);
  return rows.map((item): Listed => {
    const shown = entry.page.feed?.(item.data, q.locale);
    const row = {
      id: item.id,
      slug: item.slug,
      title: shown?.title ?? "",
      summary: shown?.summary ?? null,
      imageId: shown?.image ?? null,
      publishedAt: item.publishedAt,
      changedAt: item.publishedAt,
    };
    return { row, parts: [entry.page.base, item.slug], hidden: !shown };
  });
}

/** One more row than the page holds, to know whether more follow. */
async function listRows(c: C, settings: Settings, entry: ItemPageEntry | undefined, q: PublicFeedQuery) {
  const limit = q.limit + 1;
  if (entry) return listItems(c, settings, entry, q, limit);
  const list = q.type === "post" ? listFeedPosts : listFeedPages;
  const rows = await list(c.get("deps"), q.locale, q, limit);
  return rows.map((row): Listed => ({ row, parts: [row.slug] }));
}

/** The rows as the feed shows them: absolute addresses, the photo with its alt text in this language. */
async function toItems(c: C, q: PublicFeedQuery, listed: Listed[]) {
  const ids = listed.flatMap((l) => (l.row.imageId ? [l.row.imageId] : []));
  const photos = new Map((await listLiveMedia(c.get("deps"), q.locale, ids)).map((m) => [m.id, m]));
  const at = (path: string) => new URL(path, c.get("siteOrigin")).href;
  return listed.map(({ row, parts }) => {
    const photo = row.imageId ? photos.get(row.imageId) : undefined;
    return {
      type: q.type,
      id: row.id,
      locale: q.locale,
      url: at(href(q.locale, parts)),
      title: row.title,
      summary: row.summary,
      image: photo ? { url: at(mediaUrl(photo.key)), alt: photo.alt ?? "" } : null,
      publishedAt: row.publishedAt,
      updatedAt: row.changedAt,
    };
  });
}

/** The feed route; mounted at `/api/public/feed`, under the same rules as the rest of the public API. */
export function feedApi(plugins: PluginRegistry): Hono<PublicEnv> {
  return new Hono<PublicEnv>()
    .use("*", apiRules)
    .get("/", validate("query", PublicFeedQuerySchema), async (c) => {
      const q = c.req.valid("query");
      const { settings } = await settingsOf(c);
      const entries = feedEntries(plugins, settings);
      const entry = entries.find((e) => e.type.id === q.type);
      const known = q.type === "post" || q.type === "page" || entry;
      if (!known || !settings.locales.includes(q.locale)) throw new AppError("not_found", "Not found");
      const listed = await listRows(c, settings, entry, q);
      const page = listed.slice(0, q.limit);
      const last = page.at(-1)?.row;
      return c.json({
        items: await toItems(
          c,
          q,
          page.filter((l) => !l.hidden),
        ),
        nextCursor: last ? feedCursor(last) : null,
        hasMore: listed.length > q.limit,
        types: ["post", "page", ...entries.map((e) => e.type.id)],
      });
    });
}
