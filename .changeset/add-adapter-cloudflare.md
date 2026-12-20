---
"@pagewell/adapter-cloudflare": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/adapter-node": minor
"@pagewell/cli": minor
"create-pagewell": minor
---

Add `@pagewell/adapter-cloudflare`: one Worker with D1, R2, KV, the edge cache, rate-limit bindings, Cron Triggers, static assets, Turnstile and a guarded outgoing fetch. Core adds `pendingMigrations`, `migrationScript` and the `schema` export; `serveStatic` moves from `@pagewell/adapter-node` to `@pagewell/server`. `pagewell build` writes `public/` and the D1 migration files, and `create-pagewell --platform cloudflare` makes a Cloudflare project.
