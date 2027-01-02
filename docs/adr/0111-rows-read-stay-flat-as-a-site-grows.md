# 0111 Rows read stay flat as a site grows

- Status: proposed
- Date: 2027-01-02

## Context

A host may limit the rows a database reads per day (Cloudflare D1 on the free plan: 5 million), and refuses every read after that until
midnight UTC. Several queries read all posts or the whole search table, so each new post made them dearer. Every publish makes all stored
pages old, so crawlers had them drawn again, and the two multiplied. With the limit reached, stored pages could not be shown either, as
the site version is read first.

## Options

1. Ask owners to pay for a bigger plan: the cost still grows with every post.
2. Make each query read only what it shows, and keep the few numbers that need every post (ADR 0108).
3. Make only the changed pages old at a publish: menus, lists, related posts and plugin sections show a post in many places, so a missed
   place shows an old page until somebody notices.

## Decision

Option 2. One publish still makes every stored page old; drawing them again is now cheap. Counting several publishes as one is left open.

- Posts by id or by category keep the database off the indexes that start with `type` or `status` (`livePostById`, `livePostInCategory`).
- The newest posts per category stop at the number asked, in the order of the index of categories.
- The table `search_rows` says which `rowid` in `search_index` belongs to which entity. Only `search.repo.ts` writes the two, in one batch.
  Each save first adds the rows that are not in it yet. The migration leaves it empty, so saves made between the
  migration and the deploy are in it too.
- The number and tags of a category, and the number of published posts in the admin, are kept under the site version.
- When the database gives no answer, the last known copy of an address is served (`x-cache: stale`, `no-store`), at most a day old. `/`
  leads to the main language. An address without a copy is still an error.
- `site-growth.test.ts` draws pages and saves a post on a site with few and with many posts, and fails when D1 counts more rows.

## Consequences

- A new page, list or save belongs in `site-growth.test.ts`. The sitemap is not in it: it names every post.
- After each change of the site, the first page of a category still reads the whole category once per language.
- A page taken down can show again while the database refuses reads, if nobody opened its address since. It was public less than a day ago.
- Between the migration and the deploy of the new version, the old version writes search rows without a note. The next save notes them.
