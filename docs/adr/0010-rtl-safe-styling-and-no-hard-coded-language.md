# 0010 RTL-safe styling and no hard-coded language

- Status: proposed
- Date: 2026-12-19

## Context

Sites run in right-to-left and left-to-right languages, often both. Earlier code had bugs
where a rule named one language.

## Decision

- Styling uses logical properties only (`margin-inline-start`, `padding-inline-end`,
  `inset-inline-start`, `text-align: start`; Tailwind `ms-* me-* ps-* pe-* start-* end-*`).
  A lint check rejects `left`/`right` physical properties in styles.
- No code rule names a language code. Code asks the site's locale list (`siteLocales`) and
  locale data (direction, calendar, digits) from `@pagewell/i18n`.
- A new screen text is plain text or a named constant, never built from pieces.
- A new per-language text (caption, sample) is given for every supported locale.
- Every text feature has a test in one RTL and one LTR locale.
- Admin UI texts are English in v1; translation of the admin is a later decision.

## Consequences

- Adding a language is data, not code. Slightly more test cases per text feature.
