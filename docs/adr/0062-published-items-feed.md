# 0062 Published-items feed

- Status: accepted
- Date: 2026-12-21

## Context

Another system may want to list what a site has published, for example a directory site that shows
the content of many sites. Today it can only read the sitemap (addresses and dates, no titles), RSS
(the 20 newest posts) or `GET /api/public/posts` (posts only, newest first). None of them lets a reader
follow every change page by page, and none covers pages or plugin items with their words and photo.

## Options

1. Add titles to the sitemap. Its XML format is fixed by the sitemap protocol; readers would need our
   own extension, and it has no paging.
2. Widen `GET /api/public/posts` to pages and plugin items. Its order (newest publish first) cannot
   show a later edit of an old post, and changing it breaks its current readers.
3. A new JSON route that follows the sitemap's rules (published rows only, the same plugin page filter,
   only while the plugin is on), one content type per call, oldest change first, with a keyset cursor.

## Decision

Option 3: `GET /api/public/feed?locale=&type=&limit=&since=|cursor=`.

- `type` is `post` (default), `page` or a plugin content type (`<plugin id>:<name>`). A plugin type is
  in the feed only when its page has `feed(data, locale)`, and only while the plugin is on. `feed` is
  pure (no reads) and returns `{ title, summary?, image? }` from what the page shows, or `null` to leave
  an item out. Core checks it (`ItemFeedEntrySchema`: capped texts, a media id); a `feed` that throws
  or gives something that does not fit drops the item and is logged. Unknown types and languages the
  site does not use are a 404.
- Each item: `type`, `id`, `locale`, `url` (absolute; the home page's is `/<locale>/`, as in the sitemap), `title`, `summary` (a post's summary, a page's
  search description, a plugin's `summary`), `image` (`{ url, alt }` or null), `publishedAt`,
  `updatedAt`. Nothing else: no body, no author, no draft fields.
- Order: the time the live row last changed, then the id: `updatedAt` for posts and pages (also set
  when a scheduled item goes live), `publishedAt` for plugin items (their live copy changes only when
  they are published again, so their `updatedAt` equals `publishedAt`). A change moves the item to the end,
  so a reader that keeps `nextCursor` sees every change. `since` starts at a time (inclusive);
  `cursor` (`<time>|<id>`) continues after an item (exclusive). Not both.
- Paging: `limit` 1 to 50 (default 20). The answer also has `hasMore` and `types` (the types the feed
  offers now). An item that is left out or dropped still moves the cursor.
- Cost: at most three queries (settings, the rows, their photos), each on an existing index. The route
  sits behind the public rate limit and the public API's cache header (`max-age=60, s-maxage=300`).

| Threat                                 | Answer                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| Drafts, scheduled or trashed rows leak | The same live conditions as public pages (`livePost`, `livePage`, published item copies)   |
| A plugin item without a page leaks     | The plugin page filter and the plugin's on switch apply, as for the sitemap                |
| A plugin shows a field its page hides  | `feed` is opt-in, documented as "only what the page shows", its output checked by a schema |
| Flooding or deep scans                 | Public rate limit, page size cap, keyset paging (no offset), indexed queries, cache header |
| Ids give access                        | Ids are random and grant nothing; the posts cursor already carries them                    |

## Consequences

- A reader learns about removals only by reading the whole feed again: an unpublished item simply
  stops being listed. A signed webhook for publish, update and unpublish is the next step and gets its
  own ADR.
- The AI sees the feed's address in `get_site_info` part `summary` (`publishedFeed`).
- A plugin that wants its items listed adds `feed` to its page; without it nothing changes.
