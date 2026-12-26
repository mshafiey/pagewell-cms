# 0042 Public pages for plugin content types

- Status: proposed
- Date: 2026-12-20

## Context

Plugins keep editorial content in the core `items` table (ADR 0029): artworks, artists and
collections of a gallery, questions of an FAQ. Visitors could read them only as JSON through plugin
public routes; a business needs real pages for them (`/en/artworks/blue-sea/`), with the site's
theme, SEO tags, the sitemap and search. Plugin handlers answer JSON only, and public pages read
published rows only (ADR 0008).

## Options

1. Let plugin routes answer HTML: every plugin escapes and themes on its own, and one mistake is a
   cross-site-scripting hole on the owner's site.
2. Plugins write their pages as page blocks on core pages: no address per item, so no SEO per item.
3. A core extension point: the plugin says where its pages live, what a visitor may see of an item
   and how the theme draws it; core reads, checks, draws, caches, indexes and lists.

## Decision

Option 3: `page` in `contentTypes.register`.

- **Addresses.** `base` (`[a-z][a-z0-9-]*`, at most 40) gives `/<locale>/<base>/<slug>/`, and with
  `list`, `/<locale>/<base>/` and `/<locale>/<base>/<n>/`. At start a base that is a core address word
  (`category`, `search`, `api`, `media`, `lang`, `tag`, `author`, `feed`, `page`, `preview`) or that
  another content type already uses (of any plugin) fails the start, before anything is registered.
  `/<base>/<n>/` is list page n when it exists, else the item with that slug. While the plugin is on,
  its list wins over a core page with the same slug; off, the core page is served again.
- **Published only.** Core reads the item (`findLiveItemPage`, `findLiveItemList` in
  `@pagewell/core/public`): published copies only, only in a language of the site, only while the
  plugin is on; anything else is the normal 404. `itemLocale: "main"` is for items that hold every
  language (the gallery's): they are read in the site's main language and `view` picks the words.
- **What visitors see.** `view({ item, locale, read, settings })` returns `{ title, description,
  image, data }` or `null`. `read` is the published-only reader with `list` (offset, a top-level
  field filter), `count` and `byIds` added (the artist of an artwork, the artworks of an artist),
  capped at 4 reads (`ITEM_VIEW_READS`). The list page uses `card(item, locale)`: pure, no reads.
- **Drawing.** The plugin's `template` is the theme part `item-<base>.html` (`items-<base>.html` for
  the list), unless the theme has its own file of that name; its `css` goes before the theme's. Both
  pass the theme checks at start, CSS logical properties only (ADR 0031). `data` goes through the
  section rules: text escaped, a field ending in `Html` dropped, rich text rendered by core as
  `<field>Html`, a `mediaId` gets its `photo` with `srcset` (ADR 0040). In addition a `url` or `href`
  stays only as a site path or an http(s) link, and `src`, `srcset`, `photo`, `cover` and `brand` from
  data are dropped: `pw.picture` draws only a photo core made from a media id. The page gets the layout, the SEO and Open Graph tags (canonical, the item's
  `image`, alternates for every language of a `main` item) and the plugins' head tags (ADR 0038).
- **Cache.** Pages sit in the page cache like core pages. Publish and unpublish already bump the site
  version; a draft save changes nothing a visitor sees.
- **Sitemap and search, opt-in.** `sitemap: true` adds the items to each language's sitemap (one query
  per type) while the plugin is on. `search(data, locale)` gives the words: `publishItem` writes the
  search rows (`entity_type = 'item'`, one per site language for a `main` item), `unpublishItem`
  removes them. `searchContent` finds items only of the types the caller names (`itemTypes`); the
  search page names the opted-in types of the plugins that are on. The MCP tool and the JSON search
  are unchanged.
- **Budget.** An item page is 6 queries on a cache miss (the site version, settings, the item and the site parts) plus
  at most 4 view reads; a list page is 7 and shows at most 50 items (default 12). A list has at most
  `itemListPageCount` pages: what its items fill, within the reader's offset bound (5000, a larger
  offset is refused, never clamped) and page 999. The route, the read and the pager use that one rule,
  so no pager link points past a page the address takes.
- **Reuse.** The read (`viewItem`) and the drawing (`drawItem`) take the item they are given, so a
  preview link can later draw a draft item through the same view and template.

## Consequences

- An artwork page, an artist page with their artworks, a collection page and an FAQ page need no
  plugin HTML and no plugin route.
- The search rebuild job builds item rows too (update): after posts and pages it walks the live
  items (published copy only) of every registered type with `search`, under its own state key
  (`searchIndexItems`), so a page reindex never repeats it. A new index text version, a new type with
  `search`, or a plugin that adds `search` starts it; the sandbox writes sample item rows at once.
- A top-level field filter scans the type's live rows (no index on JSON fields); fine for the item
  counts a small business has, a later index if one grows.
- A page or post slug equal to a registered base is refused on save (update), for people and the AI,
  whether the plugin is on or off. A clash the item already had (a plugin installed later) is not
  refused again; the AI's page and post tools warn about it, and `get_site_info` lists the bases
  (`appAddresses`).
- A list card gets the plugin's settings (update): `list.card(item, locale, { settings })`. Without them a card could
  not follow a switch that the item's own page follows, such as whether prices show.
