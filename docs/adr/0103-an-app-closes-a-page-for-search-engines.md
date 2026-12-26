# 0103 An app closes single pages for search engines

- Status: accepted
- Date: 2026-12-26

## Context

An app may publish an item before its page is good enough for search engines: visitors should see it at once, but a page
without a text of its own is a weak result. `filter` (ADR 0046) hides the item from everybody, and `sitemap: { off }`
(ADR 0058) is for a whole type. So a site had to change core's answers itself: add a header to a page and cut entries out of
the sitemap's XML.

## Options

1. A yes/no function on one item's data: simple, but the sitemap would have to load the full data of up to 5000 items.
2. A stored mark, written at publish: cheap to read, but it goes stale when the rule or a related item changes.
3. The app names the closed pages with one query of its own.

## Decision

Option 3: `closedForSearch({ db, locale, locales, slug?, settings })` on `page` returns slugs of published items.

- Core draws a closed page with `<meta name="robots" content="noindex">` and leaves it out of the sitemap of that language.
  Visitors, the list page, the feed and site search do not change.
- One rule, two uses: with `slug` for the page that is drawn, without it for the sitemap. That is one more query for each, and
  only for a type that has the rule. Both answers are kept in the page cache like before.
- The app gets the database, as its hooks and tools do. It returns only slugs, and core uses them only to take pages out, so a
  wrong answer cannot show a draft (ADR 0008).
- When in doubt, closed. If the check fails, the page is drawn with `noindex` and that answer is not kept. The sitemap is then
  an error: search engines keep their last one, while a shorter one would say that pages are gone.

## Consequences

- A site no longer changes core's answers for this.
- Core cannot say why a page is closed. The app tells the owner and the AI, in its admin page, tool or guide.
- A change that opens or closes a page must be one that makes the page cache new: a publish, or the `site:changed` event.
- The size budgets of `core` and `server` grow by 500 bytes each.
