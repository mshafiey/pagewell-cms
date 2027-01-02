# Architecture

Status: accepted. This page describes the design the packages in this repo follow; the ADRs record each decision.
Decisions behind it are in [`docs/adr/`](adr/README.md).

## 1. Goal in one paragraph

Pagewell is an **MCP-first headless CMS core**. An owner's AI assistant talks to the site over
MCP and writes **drafts**; a person approves them in the admin panel; visitors see pages
rendered live from **published rows only**. The core knows no hosting platform. It talks to
the outside world through small **ports** (interfaces). An **adapter** fills the ports for one
platform (Node first, Cloudflare second) and starts the HTTP server.

## 2. Layers

From the inside out. A layer may depend only on layers above it in this list.

| #   | Layer               | Package(s)                                               | Holds                                                                                                 | Must not hold                                  |
| --- | ------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | Schemas             | `@pagewell/schemas`                                      | Zod schemas, inferred types, safe-URL and embed allow-lists                                           | I/O, platform code, business-type words        |
| 2   | Language            | `@pagewell/i18n`                                         | Locale helpers, text normalization, slugify, Jalali and Gregorian dates                               | Hard-coded language rules (ADR 0010)           |
| 3   | Rendering (pure)    | `@pagewell/render`                                       | Rich-text renderer, markdown in/out, theme engine, page renderer to HTML                              | Database, HTTP, Node or Worker APIs            |
| 4   | Domain and services | `@pagewell/core`                                         | Services (rules, permissions, hooks), repos (Drizzle SQLite queries), plugin registry, **port types** | Drivers, env parsing, HTTP                     |
| 4b  | Sample sites        | `@pagewell/samples`                                      | The sandbox's sample sites as plain data; the server passes them to core (ADR 0071)                   | Rules, one kind of business                    |
| 5   | AI surface          | `@pagewell/knowledge`, `@pagewell/mcp`                   | MCP texts and guides; MCP tools and the stateless JSON-RPC handler                                    | HTTP framework, platform code                  |
| 6   | Apps                | `@pagewell/server`                                       | Hono apps: admin API, `/mcp` route, OAuth, public site                                                | Platform bindings (they come as ports)         |
| 7   | Adapters            | `@pagewell/adapter-node`, `@pagewell/adapter-cloudflare` | Port implementations, env parsing, server entry, scheduler                                            | Business rules                                 |
| —   | Admin UI            | `@pagewell/admin`                                        | Prebuilt Angular SPA (static files)                                                                   | Any import of `core` services; talks HTTP only |
| —   | Tooling             | `create-pagewell`, `@pagewell/cli`                       | Project generator, `dev`, `doctor`, `migrate`                                                         | Runtime code used by a live site               |

Rules that keep the layers honest:

- `schemas` and `i18n` have no `@pagewell/*` dependency.
- `render` depends only on `schemas` and `i18n`, so the admin preview and the server use the
  same renderer.
- `core` never imports `@pagewell/samples`: the sandbox gets its content passed in (ADR 0071).
- `core` never imports an adapter, `hono`, `node:*` or a Worker type. A lint rule checks this.
- The public part of `server` imports only `@pagewell/core/public` (read services for
  published rows). A lint rule checks this (ADR 0008).
- `admin` uses `schemas`, `i18n` and `render` only, never `core`.

## 3. Dependency diagram

```
                      @pagewell/schemas        @pagewell/i18n
                         ^    ^    ^             ^    ^
            +------------+    |    +-------+     |    |
            |                 |            |     |    |
    @pagewell/render ---------+------------+-----+    |
        ^       ^             |            |          |
        |       |       @pagewell/core ----+----------+
        |       |          ^      ^   (ports, services, repos, plugin registry)
        |       |          |      |
        |       |  @pagewell/mcp  |   <-- @pagewell/knowledge
        |       |          ^      |
        |       +--- @pagewell/server (Hono: admin API, /mcp, OAuth, public)
        |                  ^
        |      +-----------+-------------+
        |      |                         |
        |  @pagewell/adapter-node   @pagewell/adapter-cloudflare
        |      (Node http, SQLite file,  (Workers, D1, R2, KV,
        |       disk/S3, timers)          Cron Triggers, cache)
        |
   @pagewell/admin (static SPA; served by an adapter; HTTP to admin API)

   plugins (first-party or in other repos) --> @pagewell/core (plugin contract)
```

Arrows point from user to used. Nothing points down the list.

## 4. Ports

Core declares the ports as TypeScript types (ADR 0004). Exact shapes are documented with
`@pagewell/core` when it lands.

| Port            | Used for                                                              | Node adapter                        | Cloudflare adapter  |
| --------------- | --------------------------------------------------------------------- | ----------------------------------- | ------------------- |
| `Db`            | Drizzle SQLite database + all-or-nothing `batch`                      | SQLite file                         | D1                  |
| `Storage`       | Media files                                                           | Disk or S3                          | R2                  |
| `Kv`            | Short-lived keys with TTL (OAuth codes, upload links, settings cache) | SQLite table or memory              | KV                  |
| `PageCache`     | Public page cache                                                     | Memory LRU                          | `caches.default`    |
| `Background`    | Work after the reply                                                  | Promise queue                       | `waitUntil`         |
| `Scheduler`     | Timed jobs (scheduled publish, cleanup)                               | Timer                               | Cron Triggers       |
| `RateLimiter`   | Per-key limits                                                        | Memory or SQLite counter            | Rate-limit bindings |
| `Captcha`       | Bot check on public forms and login                                   | Turnstile; off on a local site      | Turnstile           |
| `EmailSender`   | Sign-in links, invites                                                | SMTP or a provider                  | A provider          |
| `Assets`        | Sample photos, admin static files                                     | Disk                                | Workers assets      |
| `OutgoingFetch` | Requests to other servers (a photo from an https address)             | `node:https`, public addresses only | `fetch`             |
| `Clock`, `Ids`  | Time and ULIDs                                                        | Built in                            | Built in            |

All ports are bundled in one `Platform` object that the adapter builds once at start (or per
request on Workers) and passes to `createServer(platform, config)`.

## 5. Request flows

### 5.1 Visitor opens a page

```
browser -> adapter (Node http / Worker fetch)
  -> server.public app (Hono)
     -> PageCache.get(url)            hit  -> reply
     -> core/public read services (published rows only, few queries)
     -> render.renderPage(doc, theme, locale)  -> HTML string (escaped)
     -> CSP + security headers
     -> Background.run(PageCache.put)
     (no answer from the database: the last known copy, ADR 0111)
  <- HTML
```

The public app has no session, no drafts and no writes, except allow-listed public forms
(contact, newsletter), each behind `Captcha` and `RateLimiter`.

### 5.2 Owner's AI writes a draft over MCP

```
AI app -> POST /mcp (Bearer token from OAuth, PKCE)
  -> server: origin check, rate limit, token lookup -> Actor { role: ai_assistant }
  -> mcp.handle(message, ctx)  (stateless JSON-RPC, one reply per POST)
     -> tool input parsed by its Zod schema
     -> core service, e.g. posts.createDraft(actor, input)
        -> permission check (ai_assistant: drafts only)
        -> repo writes in one Db.batch + audit row (via_ai = true)
        -> hooks bus: "post.draftCreated"
  <- JSON-RPC result with a review link for the person
```

### 5.3 Person approves in the admin panel

```
admin SPA -> POST /api/admin/posts/:id/publish (session cookie, Origin check)
  -> server.admin app -> core service publish(actor, id)
     -> permission check (role may publish) -> Db.batch -> audit -> hooks "post.published"
     -> plugins react (for example a feed or webhook plugin)
  -> public cache is marked stale (site version bump)
```

### 5.4 Timed job

```
adapter Scheduler tick -> server.runJobs(now) -> core jobs (scheduled publish,
trash older than 30 days, old rows cleanup) -> each job its own Db.batch;
one weekly job per quiet tick, so a tick stays under 50 queries (ADR 0085)
```

## 6. Configuration and secrets

- A project has one `pagewell.config.ts` (site locales, plugins, adapter). Core reads a
  parsed, Zod-checked config object only.
- Secrets come only from environment variables, parsed by the adapter. Core never reads
  `process.env` or Worker env directly.

## 7. Plugins

Core keeps a registry and a hooks bus. Plugins register content types, their own tables,
admin and public routes, MCP tools, guides and hooks through the plugin contract
(`@pagewell/core/plugins`, re-exported by `@pagewell/plugin-sdk`; ADR 0029). Editorial items
live in the core item store with one draft → publish workflow; private data lives in the
plugin's own `<prefix>_*` tables. A plugin depends on `@pagewell/core` (and `schemas`), never on
an adapter, so a plugin runs on every platform.

## 8. Errors and logging

- Services throw `AppError(code, message, fields?)`. One server middleware maps codes to HTTP
  status. No stack traces or SQL in replies.
- A `Logger` port writes structured lines with a request id. Query values are never logged.

## 9. What is not in core

- Features for one business type (for example news sections or a gallery). They live in
  separate repos as plugins.
- Hosting operations: onboarding tools, per-site files, deploy workflows.

## 10. Open questions

- The `Db` type fits both the Node driver and Drizzle's D1 database at the type level
  (ADR 0015); the database contract suite must still pass on local D1 (Cloudflare adapter).
- Whether `@pagewell/render` keeps `hono/html` as a small dependency or drops it.
- Which MCP protocol versions to support at launch (checked against the current spec).
