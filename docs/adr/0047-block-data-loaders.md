# 0047 Block-data loaders

- Status: proposed
- Date: 2026-12-20

## Context

A plugin block (ADR 0031) draws only the fields an editor or the AI saved in it. Business layers need
sections that follow published content: a news front page shows the newest posts of each section,
a lead story follows a post the editor picked, a gallery grid follows its live artworks. Filling
them by hand goes stale at the next publish. Public pages read published rows only (ADR 0008) and
a page must stay well under the free plan's 50 queries per request.

## Options

1. Each plugin adds a public JSON route and visitors' browsers fill the section: no SEO, a script per
   site, and one more request per section.
2. A plugin gives a declarative query list and core runs it: safe and countable, but every new need
   (picked posts, items by a field) is a core change.
3. A plugin gives a loader function that core calls when the section is drawn, with a published-only
   reader capped per page, and core shapes the result with the rules it already has for item views.

## Decision

Option 3: `load: { adds, run }` on `ctx.blocks.add`.

- **When.** `run({ data, locale, read, settings })` runs while a page with the section is drawn (the
  live page, the preview and guest preview links), only for sections that are drawn and only while the
  plugin is on. Loaders run one after another in page order.
- **What it reads.** `read` is the published-only item reader (ADR 0042) plus three post reads in
  the page's language: `posts({ categoryId, limit })`, `postsByCategory(ids, perCategory)` (one query
  for many sections) and `postsByIds(ids)` (picked posts, in the order asked). A post comes as
  `BlockPost`: `title`, `url`, `summary`, `date`, `category`, and its cover as `mediaId`. At most
  `BLOCK_POSTS_MAX` (12) posts per read.
- **Budget.** All loaders of one page share `BLOCK_LOAD_READS` (6) reads; one more query loads the
  photos of every `mediaId` they return. A read past the budget throws; a loader that throws is
  logged (`block.load_failed`) and its section keeps only its own fields. So a page with loaders
  costs at most 7 more queries, and none without.
- **Shaping.** The loader's object joins the section's fields with the item-view rules (ADR 0042):
  text escaped by the theme, a field ending in `Html` dropped, rich text rendered by core, a `url` or
  `href` kept only as a site path or http(s) link, `photo`/`cover`/`src` dropped and a `photo` made
  by core from a `mediaId`.
- **The AI.** `adds` (one line) says which fields the loader adds; the design tools show it next to
  the block's fields as "filled in when drawn, do not set" (ADR 0044).

## Consequences

- A news "sections" block, a lead story and a gallery grid need no hand-filled data and no route.
- Cached pages are cleared on every publish (the site version), so a loader's posts are never older
  than the last publish.
- A plugin author must fit a page's loaders into 6 reads: `postsByCategory` serves many sections in one.
- Plugin items with many languages in one item (`itemLocale: "main"`) are read by the loader in the
  main language itself; core does not pick it.
