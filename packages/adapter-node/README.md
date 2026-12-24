# @pagewell/adapter-node

Runs a Pagewell site on Node 22.16 or newer: the whole site, `/admin`, the admin API and MCP on
one port. It fills core's ports (ADR 0004, 0027) and serves `createServer` from `@pagewell/server`
through `@hono/node-server`.

```ts
import { startNode } from "@pagewell/adapter-node";

const site = await startNode(
  { env: "production", adminOrigin: "https://example.com", authSecret: process.env.AUTH_SECRET! },
  { dataDir: "./data", assetsDir: "./assets", port: 3000, captcha },
);
// On shutdown: stops the jobs timer and the server (open requests get 5 seconds), waits for background work, closes the database.
process.on("SIGTERM", () => void site.close());
```

`pagewell start` from `@pagewell/cli` does this for a project, with Cloudflare Turnstile as the bot check.
With your own `captcha`, name the origin of its script in `server.public.captchaHosts`.

## What it builds

| Port            | On Node                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| `Db`            | `node:sqlite` file `<dataDir>/pagewell.db` (WAL, foreign keys, busy timeout), migrated at start        |
| `Storage`       | `diskStorage(dataDir)`: one file per key plus `.meta.json`; only `isStorageKey` keys                   |
| `Kv`            | `adapter_kv` table in the same SQLite file                                                             |
| `PageCache`     | `lruPageCache()`: in memory, at most 2000 pages and 64 MiB                                             |
| `Background`    | Promise set, drained by `close()`                                                                      |
| `RateLimiter`   | Core's `memoryRateLimiter` (one process)                                                               |
| `OutgoingFetch` | `guardedFetch()`: https only, public addresses only after DNS, never follows a redirect                |
| `Assets`        | `diskAssets(assetsDir)`: `samples/`, `ui.js`, `forms.js`, `favicon.svg`, `fonts/`                      |
| `Captcha`       | Given in options; required in `production`, off elsewhere                                              |
| `EmailSender`   | Given in options (`emailSenderFrom` of the server); none by default (setup and recovery need no email) |

The admin app comes from the installed `@pagewell/admin` (`adminDir` sets another folder, `null`
turns it off): its hashed files with a one-year cache, and its page for every other `/admin/*`
path with a CSP that allows only its own scripts (ADR 0028).

Jobs run every 5 minutes on a timer (`scheduler: "external"` turns it off). The caller's address
comes from the socket; behind a reverse proxy, set `proxyHeader` to the header it sets.

## Owner reset

Lost the owner password and the recovery codes? Someone with access to the host runs, in the
project folder with the site's settings (`NODE_ENV`, `PAGEWELL_SECRET`, `PUBLIC_URL`, data folder):

```sh
npx pagewell reset-owner            # add --username <name> when the site has more than one owner
```

It prints a link that works once for 15 minutes; using it sets a new password, ends every session
and is audited. A custom server does the same with the ports only:

```ts
const platform = await createNodePlatform(config, { dataDir: "./data", captcha });
const link = await createHostResetLink(createDeps(platform, "reset")); // from @pagewell/core
console.log(link.url); // to the operator's terminal only, never to a log
platform.close();
```

## Exports (`.`)

| Export                                                  | What it does                                          |
| ------------------------------------------------------- | ----------------------------------------------------- |
| `startNode(config, options)`                            | Builds the platform and listens; returns `NodeSite`   |
| `createNodePlatform(config, options)`                   | The ports only, for a custom server or a CLI          |
| `openDatabase`, `sqliteKv`, `diskStorage`, `diskAssets` | The ports one by one                                  |
| `lruPageCache`, `nodeBackground`                        | Page cache and background work                        |
| `guardedFetch`, `publicOnlyLookup`, `isPublicAddress`   | The outgoing-request guard                            |
| `clientIpOf`                                            | The caller's address (`serveStatic` is in the server) |
| `installedAdminDir()`                                   | The `dist` folder of the installed admin app          |
