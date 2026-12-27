# @pagewell/adapter-cloudflare

Runs a Pagewell site on Cloudflare Workers within the free plan: the whole site, `/admin`, the
admin API and MCP in one Worker, plus the background jobs on a Cron Trigger. It fills core's ports
from the Worker's bindings and serves `createServer` from `@pagewell/server` (ADR 0035).

```ts
// src/worker.ts (written by `npm create pagewell -- --platform cloudflare`)
import { createWorker } from "@pagewell/adapter-cloudflare";
import config from "../pagewell.config";

export default createWorker({ plugins: config.plugins ?? [] });
```

## What it builds

| Port            | On Workers                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| `Db`            | `d1Db(DB)`: Drizzle over D1; a batch is one transaction                                                     |
| `Storage`       | `r2Storage(MEDIA)`                                                                                          |
| `PictureSizes`  | `bindingPictureSizes(IMAGES)`, only when the Wrangler config has `"images": { "binding": "IMAGES" }`        |
| `Kv`            | `workersKv(KV)` (free plan: 1,000 writes a day)                                                             |
| `PageCache`     | `edgePageCache(caches.default)`: per data center                                                            |
| `Background`    | `ctx.waitUntil`, failures logged                                                                            |
| `RateLimiter`   | One rate-limit binding per core rule: `RL_ADMIN`, `RL_AUTH`, `RL_ACCOUNT`, `RL_OPEN`, `RL_MCP`, `RL_PUBLIC` |
| `OutgoingFetch` | `workerFetch()`: https only, no bare IP address, no private name, never follows a redirect                  |
| `Assets`        | `bindingAssets(ASSETS)`: the static assets folder (`public/`), the admin app under `admin/`                 |
| `Captcha`       | `turnstileCaptcha` from `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`; required in production             |
| `EmailSender`   | `emailSenderFrom`: Brevo or Resend by the key that is set; none without one                                 |
| `clientIp`      | `CF-Connecting-IP`                                                                                          |

## Settings

| Name                                                              | Kind   | What it is                                                                           |
| ----------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------ |
| `PAGEWELL_SECRET`                                                 | secret | 32+ random bytes (`wrangler secret put PAGEWELL_SECRET`)                             |
| `TURNSTILE_SECRET_KEY`                                            | secret | Turnstile's secret key                                                               |
| `PUBLIC_URL`                                                      | var    | The site's https address; `http://localhost:8787` locally                            |
| `ADMIN_URL`                                                       | var    | Optional: the admin's own https address, like `https://admin.example.com` (ADR 0100) |
| `TURNSTILE_SITE_KEY`                                              | var    | Turnstile's site key                                                                 |
| `BREVO_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_PROVIDER` | secret | Optional: email links (ADR 0096)                                                     |
| `OWNER_EMAIL`                                                     | secret | Optional: where the first setup link may be emailed                                  |
| `SHARED_EMAIL`                                                    | secret | Optional: `1` when several sites share the sender                                    |

While a setting is missing or a migration is pending, every request gets 503 "not set up yet";
the Worker's log names what is missing, never a value.

## Migrations

Migrations never run in a request: the first one alone has more statements than the free plan's 50
queries per request. `pagewell build` writes them as files for `wrangler d1 migrations apply`; each
file also records itself in `pw_migrations`. The Worker checks once per isolate that none is pending.

## Outgoing requests

`workerFetch` refuses `http:`, user names or passwords in the URL, every bare IPv4 or IPv6 address
(in any form `URL` accepts) and names that only exist inside a network: `localhost`, single labels,
`.local`, `.internal`, `.lan`, `.home`, `.corp`, `.private`, `.intranet`, `.home.arpa`. A Worker cannot
see which address a name resolves to, so a public name that points at a private address is not
refused here; Workers run on Cloudflare's network, which has no route into the owner's network.

## Budgets

`pnpm budget` (after `pnpm build`) bundles a Worker with one plugin through `wrangler deploy
--dry-run` and fails above 2.5 MB gzip (the free plan allows 3 MB). Tests check, on local D1, that a
request stays under 50 queries, and run core's `DB_CONTRACT` on local D1.

## Tests

Local bindings (D1, R2, KV, rate limits, static assets) come from Wrangler's `getPlatformProxy`,
in memory; nothing is deployed and no account is used.
