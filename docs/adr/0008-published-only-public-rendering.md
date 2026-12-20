# 0008 Public pages from published rows only

- Status: proposed
- Date: 2026-12-19

## Context

The public site is rendered live from the database on each request (with a cache).
Visitors must never see drafts, internal fields or reach the admin API.

## Decision

- The public server app uses only `@pagewell/core/public`: read services that return
  published rows and public fields. A lint rule blocks other `core` imports there.
- The only public writes are allow-listed forms (contact, newsletter, plugin forms that
  declare it), each with Zod validation, `Captcha` and `RateLimiter`.
- Previews of drafts are served by the admin app, behind a session, never by the public app.
- The public API is GET only; no CORS on the admin API.
- Pages are cached through the `PageCache` port; a site version bump marks them stale.

## Consequences

- A bug in an admin feature cannot leak a draft through the public app.
- Plugins that add public routes must use the same read-only entry (plugin contract).
- One narrow exception: a guest preview link shows one draft to its holder, served by the admin
  app, never the public app (ADR 0041).
