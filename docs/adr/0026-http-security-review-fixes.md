# 0026 HTTP security review: site origin, caller address, plain-http admin

- Status: proposed
- Date: 2026-12-19

## Context

A security review of `@pagewell/server` found three gaps that need a rule, not only a code fix
(the other findings are plain fixes of ADR 0025's rules):

- The public app built absolute links, the page-cache key, the form `Origin` check and the
  captcha hostname from the request's `Host` header, which the sender chooses.
- Without `clientIp` from the adapter, every caller shares one rate-limit key, so one attacker
  can lock everyone out of sign-in, or guess under one shared limit.
- A plain `http://` admin origin on a real host sends the session cookie without `Secure`.

## Options

1. Site origin: refuse a request whose `Host` differs from the configured site; or ignore `Host`
   and take every link and check from the configured origin. The second needs no new error path.
2. Caller address: make `clientIp` required; or refuse only sign-in writes when it is missing.
   Required breaks adapters that cannot always know the address (a Unix socket); only the sign-in
   limit is unsafe to share.
3. Plain http: refuse it per request in the cookie code; or at start in `assertCoreConfig`.

## Decision

- The public app takes its origin from `PublicOptions.siteOrigin`, else the admin's
  `siteOrigin` (in `createServer`), else `adminOrigin` (one host). Links, feeds, the form
  `Origin` check (exact origin) and the captcha hostname use it; the page-cache key is
  version + path. The `Host` header is never read.
- A sign-in write without `clientIp` is refused as a server failure (500, logged as an error that
  names `clientIp`). Other limits keep the shared key.
- `assertCoreConfig` refuses an `adminOrigin` that is not `https://`, except `http://` on
  `localhost`, `127.x.x.x` or `[::1]`. It runs at start and in `createDeps`.

## Consequences

- An adapter must pass `clientIp` for sign-in to work; tests that call an app directly pass one.
- A site reached by several host names serves one cached copy with the configured origin's links.
- Development on another machine over plain http needs https (or a tunnel).
