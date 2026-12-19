# 0004 Ports and adapters: no platform in core

- Status: proposed
- Date: 2026-12-19

## Context

The earlier codebase ran only on Cloudflare Workers (D1, R2, KV, Cron Triggers, caches). Few core
files name Cloudflare types, but the apps use many platform features. The new core must run
on Node (computer, Docker, cPanel, VPS) and on Cloudflare.

## Decision

- Core declares small **ports** (TypeScript types): `Db`, `Storage`, `Kv`, `PageCache`,
  `Background`, `Scheduler`, `RateLimiter`, `Captcha`, `EmailSender`, `Assets`, `Clock`,
  `Ids` (list in `docs/architecture.md`). They are grouped in one `Platform` object.
- `@pagewell/server` builds the Hono apps from a `Platform`. It has no platform code.
- **Adapters** implement the ports and start the server: `adapter-node` first,
  `adapter-cloudflare` second.
- Packages below `server` import no `node:*` module, no Worker type and no adapter;
  lint rules enforce this. Core never reads environment variables.
- A port is added only when a second platform really needs a different implementation.

## Consequences

- Core tests run on Node with fakes and a SQLite test driver; no `wrangler` in core.
- Free-plan budgets apply to `adapter-cloudflare` only, but core keeps queries per
  request low because both adapters share it.
- A little indirection: every platform call goes through a port.
