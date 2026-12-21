# 0058 SEO is always on for plugin pages

- Status: proposed
- Date: 2026-12-21

## Context

Core draws the head of every page, plugin pages too (ADR 0038, 0042). But a plugin could ship pages
with no description, a title too long for results, broken structured data, or out of the sitemap
(`sitemap` was off unless set), and nothing complained. The SEO/GEO plan wants the rules on by default,
without a developer having to remember them.

## Options

1. Docs only: easy to forget.
2. Start-time checks of everything: `view` runs per item, so its output cannot be checked at start.
3. Start-time checks for what the definition shows, and a shared test for what `view` gives.

## Decision

Option 3.

- **Sitemap on by default.** `sitemap` is left out or `true`; leaving pages out needs
  `{ off: "<reason>" }` (10 to 200 characters). `false` fails the start, naming the page.
- **`checkSeo(t)`** in `@pagewell/plugin-sdk/testing`: for each public page type of the plugin, each
  sample item and each language: `view` gives a page, a `title` of 1 to 70 characters, a `description`
  of at most 160 (missing is a problem), and its structured data fits (`StructuredDataSchema`). A type
  without samples is a problem. It returns the problems; a plugin test expects `[]`.
- `AGENTS.md` "Done means" names the rule; the SDK README shows the one-line test.
- The plugin's head stays core's: canonical, languages and dates come from the published row.

## Consequences

- Breaking before 1.0: a plugin with `sitemap: false` must give a reason; types without `sitemap` now
  appear in sitemaps.
- Business repos add one `checkSeo` test per plugin with pages.
- Image alt and `og:image:alt`, and a fallback description, are a later step of the plan.
