# 0064 Links between plugin samples

- Status: accepted
- Date: 2026-12-22

## Context

A plugin ships sample items for the sandbox (ADR 0037) and sample pages (ADR 0054). The items get
fresh ids at load, so a sample work could not name its sample maker, and a sample page's block could
not name an item. Also, an item of every language (`itemLocale: "main"`) was loaded once per site
language, so it was listed several times and site search found it once per copy.

## Options

1. Fixed ids for sample items: two loads or two plugins can clash, and real ids are never fixed.
2. A builder function that gets the ids at load: the samples can no longer be checked at start.
3. A placeholder with the shape of an id, swapped at load, as core's own samples do for photos.

## Decision

Option 3.

- `sampleItemRef(n)` (1 to 9999) makes a placeholder. The item carries it as `ref`; any id field of
  another sample item, or of a block on the plugin's sample pages, may hold it. It passes `IdSchema`.
- At start: refs are made with `sampleItemRef`, unique in the plugin, and every ref in use belongs to
  an item of the same plugin. A broken one fails the plugin's test, never a site.
- `pluginSamples` makes the refs of the plugins that are on distinct, so two plugins may use the same
  numbers.
- At load a ref becomes the item's id in the language of the row that holds it. Items may point at
  each other in both directions.
- An item of every language loads as one row, in the site's main language, like a real one. It stays
  findable in every site language (ADR 0042).

## Consequences

- `sampleItemRows` returns `{ rows, ids }` and needs the site's main language: a breaking change for
  direct callers in 0.x.
- Sample posts hold no ids, so they take no refs.
- Plugin sample photos are still open: core's own sample photos are not shipped yet.
