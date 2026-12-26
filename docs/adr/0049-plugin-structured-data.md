# 0049 Plugin structured data (JSON-LD) on live pages

- Status: proposed
- Date: 2026-12-20

## Context

Live posts and plugin item pages carry one schema.org `Article` node. A business needs a richer type:
a news site's posts are `NewsArticle`, a gallery's works are `VisualArtwork`. Page-head tags (ADR 0038)
allow only script files, named metas and preconnect links, never inline content. A JSON-LD block sits
in `<head>` as an inline `<script>`, so a value that is not escaped could close the tag and inject
markup on every visitor's page.

## Options

1. Let plugins print their own `<script type="application/ld+json">`: raw head HTML from a plugin.
2. Allow inline script in head tags: same risk, and the tag kinds of ADR 0038 grow a code path.
3. Plugins return data; core checks its shape and writes the one JSON-LD block itself.

## Decision

Option 3.

- `page.structuredData(call)` on a content type and `ctx.structuredData.posts(make)` (once per
  plugin) return a node or `null`. They get only what the live page shows: the published item and
  its view, or the live post's facts (title, summary, date, writer, category address word, tag
  names), the page and image addresses, and the plugin's parsed settings. Only live pages call them;
  a guest preview and the admin preview never do.
- `StructuredDataSchema` checks every node on every page: a schema.org `@type`, plain property names
  (no `@context`, `@id` or other keywords), text without control characters (line breaks allowed),
  numbers, yes/no, lists of at most 20, at most three levels and 8000 characters, and absolute
  http(s) addresses in address properties. A node that throws or does not fit is dropped and logged.
- The plugin node goes on core's `Article` node: its `@type` and extra properties, while core's
  facts (headline, address, date, image, writer, publisher) win. A page without a core node gets the
  plugin's node alone. For posts, the first plugin that is on and returns a node is used.
- The renderer writes the block itself and escapes `<`, `>`, `&`, U+2028 and U+2029 as JSON escapes,
  so no value can end the script element. The data block does not run, so the page CSP is unchanged.

## Consequences

- A news plugin marks posts as `NewsArticle`, a gallery plugin its works as `VisualArtwork`.
- A plugin must not put a value its settings hide (a price, an account) in the node: core cannot
  know what is private. The SDK README says so.
- Two plugins that both describe posts do not merge; the first one wins.
- The core size budget grows by 2 KiB and the server budget by 1 KiB.
- `@type` may be a list of up to three type names (update): one page can be true as two things, such as a work of art
  that is for sale (`VisualArtwork` and `Product`), and search engines read a price only on a `Product`.
