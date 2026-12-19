# @pagewell/server

The HTTP layer of Pagewell: [Hono](https://hono.dev) apps that turn the core services into the
admin API, MCP, OAuth and the public site. It holds no platform code: an adapter builds a
`Platform` of ports and passes it with each request (ADR 0025).

```ts
import { createAdminApp } from "@pagewell/server";

// Once, at startup. Plugins bring their MCP tools and guides.
const admin = createAdminApp({ mcp: { tools, guides }, siteOrigin: "https://example.com" });

// Per request: the adapter's platform and the caller's address.
const response = await admin.fetch(request, { platform, clientIp });
```

## Exports (`.`)

| Export             | What it does                                                    |
| ------------------ | --------------------------------------------------------------- |
| `createAdminApp()` | The admin API under `/api/admin`                                |
| `RequestInfo`      | What each request brings: `platform` and `clientIp`             |
| `ServerEnv`        | Hono's environment of every route (for routes added by plugins) |
| `MAX_JSON_BYTES`   | The largest JSON body the admin API reads                       |

## Admin API

| Path                        | What                                                                    |
| --------------------------- | ----------------------------------------------------------------------- |
| `GET /api/admin/health`     | `{ status: "ok" }` when the database answers                            |
| `/api/admin/auth/*`         | Sign-in (password, links, recovery code, setup), second factor, account |
| `/api/admin/auth/passkey/*` | Passkeys: register, remove, sign in                                     |
| `/api/admin/users`          | People: list, invite (the link is returned), name, role, (de)activate   |
| `/api/admin/settings`       | Read and change the site settings                                       |
| `/api/admin/audit`          | The audit log                                                           |

## Rules

- Every route checks its input with a schema from `@pagewell/schemas`; rights live in the services.
- Every state change needs `Origin` = the admin origin; the session cookie is `HttpOnly`,
  `SameSite=Strict` and, on https, `__Host-` and `Secure`.
- Rate limits go through the `RateLimiter` port with core's rules; past a limit: 429 + `retry-after`.
- Work whose timing must not leak (is this email known?) runs after the answer through `Background`.
- Errors have one shape, `{ error: { code, message, fields? } }`; no stack or SQL reaches a client.
