# 0046 A plugin page filter from settings

- Status: proposed
- Date: 2026-12-20

## Context

A business may want some published items off its public pages for a while, chosen by a setting: a
shop or gallery that hides sold pieces, a directory that hides closed places. A `view` that returns
`null` hides the item page, but the list, its count and pager and the sitemap still show the item, so
the list has holes and points at 404 pages. A `card` that skips items would break the page count
(ADR 0042: one rule for the route, the read and the pager).

## Options

1. Let `card` return nothing: a page with fewer cards than `perPage` and a pager that counts hidden items.
2. Filter after the read: reads more rows than shown, and the query budget grows with hidden items.
3. A field rule from the plugin's settings, run in the queries themselves.

## Decision

Option 3: `filter({ settings })` on `page` returns an `ItemFilter` or `null`.

- `ItemFilter` gains `{ field, not }` beside `{ field, equals }`: the items whose top-level field
  differs from the value or is missing (SQL `IS NOT`). Field names stay plain names; values are text,
  numbers or yes/no.
- Core applies the rule to the item page read (a hidden item is the normal 404), to the list and its
  count (so `total`, the pager and the last page follow it) and to the sitemap. No extra query: the
  rule is part of the queries ADR 0042 already makes.
- `filter` is pure and gets the parsed settings from the settings core already read; a settings save
  bumps the site version, so cached pages follow the change.

## Consequences

- A "hide sold" style setting needs one line in the plugin.
- Site search rows are written at publish and still find a hidden item (its result leads to a 404)
  until it is unpublished or published again; a later change can filter search too if needed.
  Update 2026-12-21: site search applies the same rule in its one query, so it follows the setting.
- The rule scans the type's live rows like the existing field filter (ADR 0042).
