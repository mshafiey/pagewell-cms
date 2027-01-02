# 0108 Counts of a list are kept until the site changes

- Status: proposed (the rule about a visitor's choice: replaced by ADR 0110)
- Date: 2027-01-01

## Context

A list a visitor narrows (ADR 0106) shows how many items each filter has. Each number group reads every item of the type, on every page of
the list. A host may limit the rows read per day (Cloudflare D1 on the free plan: 5 million). With 2,400 items one list page read about
25,000 rows for its numbers alone, so a search engine that visits all pages can use up a day's rows.

## Options

1. An index for each field: the numbers still read every item.
2. A table with the numbers, updated at each publish: fast, but every plugin field needs its own upkeep.
3. Keep the answers in the page store, under the site version.

## Decision

Option 3. `count` and `values` over the whole list (no rule, or only the page's own filter) are kept beside the stored pages. A change to the
published site makes them old at once, like the pages. Numbers of a visitor's choice are never kept: there is no end to the choices, and
anybody could fill the store.

## Consequences

- All pages of a list and all its narrowed versions share one set of numbers per language.
- A store that keeps nothing still works: the numbers are then read each time, as before.
- A narrowed list still reads the items of its type once or twice (ADR 0106).
