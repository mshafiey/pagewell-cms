# 0106 Lists a visitor narrows

- Status: proposed
- Date: 2026-12-26

## Context

The list pages of an app (ADR 0042) show every published item, newest first. With many items a visitor cannot find a small one, or the ones
of one kind. The page store ignores what follows `?` in an address, so a filter in the address would show the same stored page to everybody.

## Options

1. The browser loads all items and filters them: quick to build, but slow with many items, and nothing works without script.
2. The server filters, and each choice is stored: fast again, but the store must know every valid value before the page is drawn, or
   anybody can fill it with nonsense addresses.
3. The server filters and draws such a page for each request, like the search page.

## Decision

Option 3.

- `page.list.find` names the `params` an address may carry. `choose` gets their raw text and answers with what it accepts, the rules
  (`where`) and the `order`. What it leaves out is gone: it is not in a link and not on the page.
- The rules are data, never SQL: equal, not equal, a range, any of several rules, at most 30 conditions. A field name is checked before it
  becomes a JSON path. The page's own `filter` always counts, so a choice only takes more away.
- `more` gives the template its filters as `find`. `read.values` counts the values of a field. Both functions share 8 reads.
- The links to other pages and languages keep the choice. The page works without script.
- A narrowed list is `noindex`, names the plain list as its main address, is never stored and counts for the visitor rate limit of the
  search page. An address without a declared name is the stored plain list, as before.

## Consequences

- Each narrowed page costs the database reads of its queries. They read the items of one type and one language; a test with 2,000 items is
  in the pull request. A site with many more needs an index for its fields first.
- Text is sorted by the database: capital letters do not matter, but letters such as `Ö` come after `Z`.
