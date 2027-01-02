# 0110 The items of a visitor's choice are kept

- Status: proposed
- Date: 2027-01-02

## Context

A list a visitor narrows (ADR 0106) looks through all items of its type twice: for the page and for the number. ADR 0108 keeps the numbers
of the whole list, but nothing of a choice, as anybody could fill the store. With 2,400 items each such page still read 2,500 to 7,200
rows, page 2 as much as page 1. A crawler that follows the filters can use up a day's rows on a host that limits them (ADR 0108).

## Options

1. An index for each field: each plugin has its own fields, and orders and ranges on a group need many of them.
2. Keep the finished page of each choice: every page of it is one more search and one more entry.
3. Keep the ids of a choice's items, in their order, and read each page by id.

## Decision

Option 3, in the page store under the site version like the numbers. This replaces the last rule of ADR 0108.

- Only a choice that finds something is kept. A made-up value finds nothing, so it takes no place. The stores drop old entries by
  themselves, and the visitor rate limit of narrowed lists stays.
- `robots.txt` closes the addresses that carry a declared name, for every crawler that may read the site. Other names (`utm_source`) stay
  open. The plain list, its pages and the sitemap have every item, and narrowed lists were `noindex` already.

## Consequences

- The first visit of a choice looks through the items once, the next ones read only the items they show.
- A crawler that ignores `robots.txt` and tries ever new choices still costs one search for each.
- A search engine can no longer read the `noindex` of a narrowed list. The links to them should be `nofollow`.
