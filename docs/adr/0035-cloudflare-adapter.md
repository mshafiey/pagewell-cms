# 0035 The Cloudflare adapter

- Status: proposed
- Date: 2026-12-20

## Context

A site must also run on a Cloudflare account within the free plan: Worker < 3 MB gzip, 10 ms CPU and
50 D1 queries per request (cron runs included). Core and server have no platform code; the Worker
needs D1, R2, KV, the edge cache, rate limits, cron jobs and static files, and must apply migrations.

## Options

1. Two Workers (admin, public), migrations applied in the first request: separate CPU budgets, but
   two configs, and the first migration alone has about 100 statements: more than one request may run.
2. One Worker, migrations as files that `wrangler d1 migrations apply` runs before a deploy, the
   Worker only checks that none is pending.

## Decision

- One Worker (`createWorker({ plugins })`): its bundle is 0.48 MB gzip with a plugin, far under the limit.
- Ports: `d1Db` (Drizzle D1 with its own batch, since Drizzle's cannot bind a raw statement),
  `r2Storage`, `workersKv`, `edgePageCache` (`caches.default`), `waitUntil` for background work,
  one rate-limit binding per core rule (`RL_<RULE>`, numbers checked against core by a test),
  `bindingAssets` over the static assets binding, `turnstileCaptcha`, and `workerFetch`.
- `workerFetch` refuses non-https, credentials in the URL, every bare IP address and private names
  (`localhost`, `*.local`, `*.internal`, single labels, …). A Worker cannot see the address a name
  resolves to; Workers run on Cloudflare's network with no route to the owner's private network.
- `clientIp` comes from `CF-Connecting-IP`, which Cloudflare sets and a caller cannot.
- `pagewell build` writes `public/` (page scripts, fonts, the admin app) and one SQL file per
  migration (core first, then plugins); each file also writes its `pw_migrations` row, so the
  runner and `pendingMigrations` agree with Wrangler. A file that exists is never rewritten.
- The Worker checks pending migrations once per isolate (two queries per scope) and answers 503,
  logging the names, until they are applied. Missing settings also give 503; the log names them.
- Settings: secrets `PAGEWELL_SECRET`, `TURNSTILE_SECRET_KEY`; vars `PUBLIC_URL`,
  `TURNSTILE_SITE_KEY`. Turnstile keys are required in production.
- `serveStatic` (admin app, page scripts, fonts) moves from adapter-node to `@pagewell/server`:
  both adapters use it.
- Local D1 for tests comes from Wrangler's `getPlatformProxy` in plain Vitest; Wrangler is the only
  new dev dependency (the Workers Vitest pool needs an older Vitest).

## Consequences

- A deploy is `pagewell build`, `wrangler d1 migrations apply --remote`, `wrangler deploy`.
- Two tracking tables on D1: Wrangler's `d1_migrations` (file names) and `pw_migrations`.
- The owner's one-time links (`pagewell setup-link` and `reset-owner`, ADR 0018) are made on the owner's computer with
  `--remote` or `--local`: core makes the link in a throwaway database with the site's accounts, and only its row, with the
  hash of the token, goes to D1 as an SQL file through the project's Wrangler. Its first statement stops the file when the
  owners changed in between or the two clocks differ by 5 minutes or more. Every text in the file is the hex of its bytes:
  Wrangler takes `BEGIN TRANSACTION;` out of a file, also inside quotes. Wrangler's log file, which keeps all it prints,
  is off. Access to the Cloudflare account is the proof of ownership.
- Not done yet: `doctor` for Worker settings, and CPU numbers measured on Workers itself (Miniflare does not report CPU).
