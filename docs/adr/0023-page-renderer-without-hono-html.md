# 0023 The page renderer: pure, in `render`, with its own small HTML tag

- Status: proposed
- Date: 2026-12-19

## Context

The earlier codebase drew public pages in a separate package that used `hono/html` for its escaping
template tag and read the database itself (published rows through core). In the new layout `render`
depends only on `schemas` and `i18n`, runs in the browser for the admin preview, and a lint rule
forbids `hono` below the server layer (ADR 0004, 0014). `core` depends on `render`, so `render`
cannot call core's read services.

## Options

1. Keep `hono/html` as a dependency of `render`: a known tag, but it pulls a server framework into
   the browser bundle and breaks the layer rule.
2. A small own tagged template in `render`: about 40 lines, the same escaping as the rich-text
   renderer, no dependency.
3. Plain string building with `escapeHtml` calls everywhere: easy to forget one escape.

## Decision

- Option 2. `html` escapes every interpolated value unless it is an `Html` value made by `html` or
  `raw`; lists are joined; `null`, `undefined` and booleans print nothing; any other object prints as
  escaped text. `raw` is only for our own CSS and markup from the allow-list renderers.
- The page renderer is pure and lives in `render`: the themed document (`renderPage`), the starter
  theme, the platform parts (forms, chart, players, language links, pager), the brand CSS, pick mode
  for the editor's preview, and the site data of each route made from rows the caller hands in
  (`SiteView`, `CardRow`, `pageData`, `postRouteData`, `categoryRouteData`, `siteBase`).
- Reading those rows (published only) stays in core's public read side; the caller passes them in.
  Address rules (`href`, `mediaUrl`) live in `render`, so preview and server make the same links.
- Business-type parts of the earlier renderer (news sections, tip form, cafe forms, ads, analytics)
  are not ported; they return as plugins.

## Consequences

- One renderer for the server and the admin preview, with no server framework in the browser.
- The tag is ours to keep correct; tests cover escaping, lists and look-alike objects.
- `render` grows (starter theme CSS and templates, words in every language); its size budget is
  raised to hold them.
