# 0025 Server apps, request info and HTTP security

- Status: proposed
- Date: 2026-12-19

## Context

`@pagewell/server` turns the core services into HTTP (ADR 0004). The earlier codebase had two
Workers: the admin API on its own host and the public site on another, both reading Worker
bindings (`c.env.DB`, rate-limit bindings, `waitUntil`) directly. The new core takes a `Platform`
of ports instead. On Node one process serves the site, the admin (`/admin`), the admin API and MCP
on one host by default; on Workers some ports belong to one request (`waitUntil`). The caller's
address comes from different places (socket, `cf-connecting-ip`, a trusted proxy header). The
security review of the auth services left the HTTP-level rules (cookies, CSRF, CORS, headers, rate
limits) to this layer.

## Options

1. Build the apps from the platform once (`createAdminApp(platform)`): simple, but a Worker would
   rebuild every app per request to pass its `waitUntil`.
2. Build the apps once without a platform and pass the platform with each request as Hono's
   environment: one build per process, and an adapter may hand per-request ports.

## Decision

Option 2.

- Apps are built once and take `RequestInfo = { platform, clientIp? }` per request (Hono's `Bindings`).
  `createServer(options)` puts both on one host and answers `fetch(request, info)`: `/api/admin`,
  `/mcp`, `/oauth/*`, `/.well-known/oauth-*`, `/upload/*` and `/preview/*` go to the admin app,
  everything else to the public site. The adapter serves the admin SPA (`/admin`) and static files.
- The adapter finds the caller's address and passes `clientIp`; the server reads no address header.
  It is the key of the per-address rate limits and the sign-in audit hash.
- **Rate limits** go through the `RateLimiter` port with core's rules: `admin` on every admin API
  request, `auth` on sign-in writes, `account` per login name (after the captcha) and per person on
  costly account actions, `open` on OAuth endpoints, `mcp` per connected app and person, `public` on
  visitor forms and search. Past a limit the answer is 429 with `retry-after: 60`.
- **CSRF**: every state-changing admin request must carry `Origin` equal to `adminOrigin`; a missing
  `Origin` is refused. Machine endpoints (`/mcp`, OAuth) refuse a request whose `Origin` is present
  and foreign, before any token is read.
- **Cookies**: the session cookie is `HttpOnly`, `SameSite=Strict`, `Path=/`, with the session's
  expiry. On an `https` admin it is `__Host-pw_session` and `Secure`; on plain `http` (local
  development only) it is `pw_session` without `Secure`, because browsers drop it otherwise.
- **CORS**: the admin API sends no CORS headers (same origin only).
- **Headers**: admin API answers carry `default-src 'none'; frame-ancestors 'none'`, `X-Frame-Options:
  DENY`, `nosniff`, `no-referrer`, HSTS, same-origin CORP and COOP, and `cache-control: no-store`.
- Bodies are capped before any parse (1 MiB of JSON). Errors use one JSON shape; a 5xx is logged as
  an error, a refused request (401, 403, 429) as one warning line without the body.
- **MCP over HTTP**: a request of the stateless revision must repeat its version, method and name
  (tool, prompt or resource) in `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name`; a missing or
  different header is HTTP 400 with JSON-RPC `-32600`, so a gateway and the server never read one
  request two ways. An unsupported version (in `_meta` or the header) is HTTP 400.
- `/oauth/authorize` sends the browser to the admin's consent page (`/admin/oauth/authorize`) with
  the same query; the admin SPA asks the person.
- A reset (email or hosting link, recovery code) is a first factor like a password: the answer is
  the second-factor ticket when the person has one, never a session.
- **Public app**: imports only `@pagewell/core/public` and `/ports` (a lint rule on
  `packages/server/src/public/**`). Live pages are kept in `PageCache` by site version + host + path
  (one query on a hit) and stored after the answer through `Background`; browsers revalidate every
  time. Pages carry a strict CSP (`script-src 'self'`, no inline script); the adapter may add the
  captcha provider's origins (`captchaHosts`). Visitor forms need the same host in `Origin` and a
  solved captcha on that host.
- **Previews** of drafts (the admin's site preview, the theme preview link) are drawn by the code that
  draws the live page, with no script (`NO_SCRIPTS`, CSP `sandbox`). The MCP server gets that renderer
  (`McpRender`) by default.
- **Jobs**: one entry point, `runJobs(platform)`, which the adapter calls every 5 minutes. Due posts and
  pages go live and the search index catches up on every run; the weekly jobs (backup, trash, audit,
  deleted media) run when the `jobs:weekly` key in `Kv` is gone, which they set for a week (an hour
  after a failure). Each job runs on its own: one failing leaves the others.
- At start `createServer` registers the sandbox's content guard.

## Consequences

- Workers can pass a `Background` per request; Node builds one platform at start.
- Tests call `app.request(url, init, { platform })` with the fakes; no server process is needed.
- A site behind a proxy must tell its adapter which header to trust, or every caller shares one
  rate-limit key.
