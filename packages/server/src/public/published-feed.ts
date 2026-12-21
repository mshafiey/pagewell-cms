import {
  AppError,
  type ItemPageEntry,
  isPluginOn,
  itemFeedRow,
  itemLocaleFor,
  itemPageFilter,
  itemPages,
  keysetCursor,
  listLiveMedia,
  listPublishedItems,
  listPublishedPages,
  listPublishedPosts,
  type PluginRegistry,
  type PublishedRow,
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
/** One page of the feed: the rows it shows, and where the next page starts. */
type FeedPage = { rows: PublishedRow[]; nextCursor: string | null; hasMore: boolean };

/** Plugin content types in the feed: their page has `feed` and their plugin is on. */
const feedEntries = (plugins: PluginRegistry, settings: Settings): ItemPageEntry[] =>
  itemPages(plugins).filter((e) => e.page.feed && isPluginOn(settings.plugins, e.pluginId));

/** The first `limit` of `rows` (read one more, to know whether more follow), with the next cursor. */
function pageOf<T extends { id: string }>(rows: T[], limit: number, timeOf: (row: T) => string) {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    page,
    nextCursor: last ? keysetCursor(timeOf(last), last.id) : null,
    hasMore: rows.length > limit,
  };
}

/** Plugin items: an item its plugin leaves out (or whose `feed` fails) is not shown, but the cursor passes it. */
async function itemsPage(
  c: C,
  settings: Settings,
  entry: ItemPageEntry,
  q: PublicFeedQuery,
): Promise<FeedPage> {
  const deps = c.get("deps");
  const at = itemLocaleFor(settings, entry, q.locale);
  const rows = await listPublishedItems(
    deps.db,
    entry.type,
    at,
    q,
    q.limit + 1,
    itemPageFilter(settings, entry),
  );
  const { page, ...next } = pageOf(rows, q.limit, (item) => item.publishedAt);
  const refused = () => deps.log.warn("plugin feed entry dropped", { type: entry.type.id });
  return { rows: page.flatMap((item) => itemFeedRow(entry, item, q.locale, refused) ?? []), ...next };
}

async function contentPage(c: C, q: PublicFeedQuery): Promise<FeedPage> {
  const list = q.type === "post" ? listPublishedPosts : listPublishedPages;
  const rows = await list(c.get("deps"), q.locale, q, q.limit + 1);
  const { page, ...next } = pageOf(rows, q.limit, (row) => row.changedAt);
  return { rows: page, ...next };
}

/** The rows as the feed shows them: absolute addresses, the photo with its alt text in this language. */
async function toItems(c: C, q: PublicFeedQuery, rows: PublishedRow[]) {
  const ids = rows.flatMap((row) => (row.imageId ? [row.imageId] : []));
  const photos = new Map((await listLiveMedia(c.get("deps"), q.locale, ids)).map((m) => [m.id, m]));
  const at = (path: string) => new URL(path, c.get("siteOrigin")).href;
  return rows.map((row) => {
    const photo = row.imageId ? photos.get(row.imageId) : undefined;
    return {
      type: q.type,
      id: row.id,
      locale: q.locale,
      url: at(href(q.locale, row.path)),
      title: row.title,
      summary: row.summary,
      image: photo ? { url: at(mediaUrl(photo.key)), alt: photo.alt ?? "" } : null,
      publishedAt: row.publishedAt,
      updatedAt: row.changedAt,
    };
  });
}

/** The feed route; mounted at `/api/public/feed`, under the same rules as the rest of the public API. */
export function publishedFeedApi(plugins: PluginRegistry): Hono<PublicEnv> {
  return new Hono<PublicEnv>()
    .use("*", apiRules)
    .get("/", validate("query", PublicFeedQuerySchema), async (c) => {
      const q = c.req.valid("query");
      const { settings } = await settingsOf(c);
      const entries = feedEntries(plugins, settings);
      const entry = entries.find((e) => e.type.id === q.type);
      const known = q.type === "post" || q.type === "page" || entry;
      if (!known || !settings.locales.includes(q.locale)) throw new AppError("not_found", "Not found");
      const { rows, ...next } = entry ? await itemsPage(c, settings, entry, q) : await contentPage(c, q);
      return c.json({
        items: await toItems(c, q, rows),
        ...next,
        types: ["post", "page", ...entries.map((e) => e.type.id)],
      });
    });
}
