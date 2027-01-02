# @pagewell/server

The HTTP layer of Pagewell: [Hono](https://hono.dev) apps that turn the core services into the
admin API, MCP, OAuth and the public site. It holds no platform code: an adapter builds a
`Platform` of ports and passes it with each request (ADR 0025).

```ts
import { createServer } from "@pagewell/server";

// Once, at startup. The plugins bring their routes, MCP tools, guides and hooks (ADR 0029).
const server = createServer({
  plugins: createPluginRegistry(config.plugins),
  admin: { siteOrigin: "https://example.com" },
});

// Per request: the adapter's platform and the caller's address.
const response = await server.fetch(request, { platform, clientIp });

// Every 5 minutes (`JOBS_EVERY_MINUTES`): scheduled posts, search index, webhook; once a week, one weekly job
// per quiet run (backup, clean-ups), so a run stays under 50 queries (ADR 0085).
await server.runJobs(platform);
```

## Exports (`.`)

| Export                                 | What it does                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| `createServer()`                       | Both apps on one host, plus `runJobs`                                          |
| `createAdminApp()`                     | The admin API under `/api/admin`, MCP, OAuth, upload, preview and answer links |
| `createPublicApp()`                    | The public site: live pages, feeds, media files, `/api/public`                 |
| `runJobs()`                            | The background work (also on the server object)                                |
| `mcpRender`                            | The page renderer the MCP server gets by default                               |
| `drawThemePage()`, `drawSitePreview()` | Pages drawn with changes that are not live yet                                 |
| `drawGuestPreview()`                   | One draft for a guest preview link (ADR 0041)                                  |
| `RequestInfo`                          | What each request brings: `platform` and `clientIp`                            |
| `ServerEnv`                            | Hono's environment of every route (for routes added by plugins)                |
| `MAX_JSON_BYTES`                       | The largest JSON body the admin API reads                                      |
| `turnstileCaptcha()`                   | Cloudflare Turnstile as the `Captcha` port; `TURNSTILE_ORIGIN` for the CSP     |
| `serveStatic()`                        | The admin app at `/admin`, page scripts, icon and fonts, from `Assets` ports   |

## Admin API

| Path                        | What                                                                    |
| --------------------------- | ----------------------------------------------------------------------- |
| `GET /api/admin/health`     | `{ status: "ok" }` when the database answers                            |
| `/api/admin/auth/*`         | Sign-in (password, links, recovery code, setup), second factor, account |
| `/api/admin/auth/passkey/*` | Passkeys: register, remove, sign in                                     |
| `/api/admin/users`          | People: list, invite (the link is returned), name, role, (de)activate   |
| `/api/admin/settings`       | Read and change the site settings                                       |
| `/api/admin/audit`          | The audit log                                                           |
| `/api/admin/webhook`        | The signed webhook: set, rotate the secret, remove (ADR 0063)           |
| `GET /api/admin/plugins`    | The installed plugins with their status (the Apps screen)               |
| `PUT …/plugins/{id}`        | Turn one plugin on or off, `{ "on": true }` (owners and admins)         |
| `/api/admin/plugins/{id}/*` | A plugin's admin routes: session, origin check, then its guards         |

## Public site

| Path                                    | What                                                        |
| --------------------------------------- | ----------------------------------------------------------- |
| `GET /`                                 | To the visitor's language (cookie, then `Accept-Language`)  |
| `GET /{locale}/`, `/{locale}/{slug}/`   | Home, a post or a page (published rows only)                |
| `GET /{locale}/category/{slug}/[n/]`    | A category's posts, 12 a page, `?tag=` filter               |
| `GET /{locale}/search/?q=`              | Search (rate limited, never stored)                         |
| `GET /lang/{locale}?next=`              | Language switch (a path on this site only)                  |
| `robots.txt`, `llms.txt`, sitemaps, RSS | Feeds, by the owner's AI switches                           |
| `GET /media/...`                        | Media files with file headers (no query)                    |
| `/api/public/*`                         | `posts`, `search`, `redirect`; `POST contact`, `newsletter` |
| `GET /api/public/feed`                  | Published items for other sites and apps (ADR 0062)         |
| `GET /api/public/plugins/{id}/*`        | A plugin's reads: published items only, 404 while it is off |
| `GET …/plugins/{id}/scripts/{name}.js`  | A plugin's own page script: fixed code, no query (ADR 0081) |

Every page and feed is kept in the `PageCache` port by site version, so a hit costs one query;
any published change bumps the version. A test keeps every page under 50 queries on the biggest
site we plan for.
While the database refuses reads (a daily limit), the last known copy is served with
`x-cache: stale` (ADR 0111).

## Rules

- Every route checks its input with a schema from `@pagewell/schemas`; rights live in the services.
- Every state change needs `Origin` = the admin origin; the session cookie is `HttpOnly`,
  `SameSite=Strict` and, on https, `__Host-` and `Secure`.
- Rate limits go through the `RateLimiter` port with core's rules; past a limit: 429 + `retry-after`.
- Work whose timing must not leak (is this email known?) runs after the answer through `Background`.
- Errors have one shape, `{ error: { code, message, fields? } }`; no stack or SQL reaches a client.
