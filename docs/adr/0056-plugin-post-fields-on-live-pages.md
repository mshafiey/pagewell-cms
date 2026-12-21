# 0056 Plugin post fields on live pages

- Status: proposed
- Date: 2026-12-21

## Context

Plugin fields on core posts (ADR 0052) are saved by people and read by the AI, but public pages do not
see them. A news plugin needs its corrections note on the live post page and in its `NewsArticle`
JSON-LD (ADR 0049). Public pages read published rows only (ADR 0008), and the theme engine prints a
field ending in `Html` raw.

## Options

1. A plugin reads `post_plugin_fields` in its own block loader: every plugin repeats the "live only" rule.
2. Core reads the fields of the live post once per post page and hands them to the structured-data
   maker and to the theme.

## Decision

Option 2.

- `listLivePostFields(deps, settings, postId)` in `@pagewell/core/public`: one query, joined to the
  post with the live rule (published, not trashed, a publish date), only for plugins that are on, each
  value parsed again by the plugin's schema (a value that no longer fits is left out). No query when no
  plugin that is on declares post fields.
- The structured-data maker gets `fields`: its own plugin's fields only, or `null`.
- The theme gets `post.fields.<plugin id with _ for ->`, shaped like a plugin item's view (ADR 0042):
  rich text becomes `…Html` made by core, a field already named `…Html` is dropped, unsafe links dropped,
  a `mediaId` gets its `photo` (the fields are read before the page's one media read, which takes their ids).
- Guest previews and the admin preview do not call it.
- Fields have no draft copy: a change on a live post shows at once (the save sends `site:changed`, so
  cached pages are drawn again). Only people with publish rights may
  make it (ADR 0052, with the state re-checked in the write).

## Consequences

- A corrections note shows on the post page and in JSON-LD with no plugin SQL.
- A post page makes one more query while such a plugin is on.
