# 0029 Plugin contract v2 and the generic item store

- Status: proposed
- Date: 2026-12-20

## Context

Business repos (the first one is a news site) install `@pagewell/*` from npm and add what they
need as plugins, with no change to core files. The earlier contract could add admin routes, MCP
tools and hooks; content types were a name only, public routes were collected but never served,
and plugins had no tables of their own. The spec left one question open: should plugin content
live in a generic core store, or in each plugin's own tables?

## Options

1. Generic core store only: one workflow for every type, but private data (form inboxes, sync
   state) would be forced into a publish workflow it does not have.
2. Own tables only: flexible, but every plugin rebuilds drafts, publishing, the AI rule and the
   public read side, and each copy can get the drafts-only rule wrong.
3. Both, by kind of data: editorial items in a core store; private data in the plugin's own tables.

## Decision

Option 3.

- **Content types** use the core `items` table: `type` = `<plugin id>:<name>`, a `draft` JSON the
  type's Zod schema checks on every save, a `published` JSON copy, slug unique per type and locale.
  Services: `saveItemDraft` (AI allowed through the type's `edit` permission), `publishItem` and
  `unpublishItem` (people only, the type's `publish` permission, which the registry refuses if it
  is AI-safe), `getItem`, `listItems`. Visitors read through `itemReader`, published copies only.
  Items are in the backup's content part. No generic MCP tools per type: a plugin writes its own
  tool on `saveItemDraft` (simple first; one service keeps the drafts-only rule in one place).
- **Own tables** come as `migrations` in the definition. Every object they create, change, write
  or read (`FROM`, `JOIN`, `REFERENCES` too) must start with `<prefix>_`. The scan drops comments
  and strings first, allows only schema changes and writes, and refuses PRAGMA, ATTACH, DETACH
  and VACUUM anywhere. It runs when the registry is built and again in `migratePlugins`, which
  applies them after core, plugin by plugin in config order, each in its own `pw_migrations`
  scope with checksums. Plugins still run with full trust; the scan stops mistakes and keeps a
  migration away from core tables.
- **The contract** (`@pagewell/core/plugins`, re-exported by `@pagewell/plugin-sdk`): manifest,
  `about`, permissions, Zod settings, `migrations`, and `setup(ctx)` with `hooks.on`,
  `routes.admin` (optional Zod `input`), `routes.public` (GET, gets the item reader, never the
  database), `contentTypes.register`, `mcp.tool` (AI-safe permission only), `guides.add` (id
  starts with `<plugin id>-`, passed to `buildGuides`) and `admin.extension`.
- **Guards live in core.** Each route and tool is wrapped at start: plugin on, permission, input
  parse. Handlers answer JSON only; there is no way to answer HTML. An off plugin's routes are a
  404, and its MCP tools and guides are left out of that request's lists. Hooks are attached to
  every bus (requests, upload and preview links, jobs) and read the on/off state only when one of
  their events fires, with a 2 s timeout.
- **No secrets in plugin code.** Handlers and hooks get `PluginDeps`: `config` holds only `env`,
  `adminOrigin` and `allowedPlugins`, never `authSecret`. Every non-GET plugin admin request is
  audited (`plugin.request`: plugin, method, route, actor, outcome). A route is served only when
  the raw path starts with `/api/{admin,public}/plugins/<id>/`.
- `CORE_VERSION` is the plugin API version, kept by hand with the contract; `requires` is a caret
  range of it. `@pagewell/plugin-sdk/testing` runs a plugin against a real core in a test.

What the news site needs, checked against the earlier codebase:

| News need                                                      | Covered                                     |
| -------------------------------------------------------------- | ------------------------------------------- |
| News items are posts with categories                           | yes, core posts                             |
| Tips inbox table                                               | yes, own migrations                         |
| Tips admin API (list, mark done)                               | yes, admin routes                           |
| Tip photos shown to the editor                                 | no: handlers answer JSON only, no files     |
| MCP: list tips (read), draft a post from a tip                 | yes, plugin tools on core services          |
| A guide for the owner's AI                                     | yes, `guides.add`                           |
| Sections and breaking-bar settings                             | yes, Zod settings                           |
| Public tip form (captcha, rate limit, photos without metadata) | no: public forms                            |
| Home page sections and breaking bar blocks                     | no: plugin blocks need render support       |
| News theme templates                                           | no: themes from a package                   |
| Tips screen in the admin                                       | link only: real screens need schema screens |
| Deleting old tips after 90 days                                | no: plugin jobs                             |
| News sample site in the sandbox                                | no: plugin samples                          |

## Consequences

- A business plugin gets drafts, publishing, the AI rule and published-only reads for free.
- The server must mount the routes, tools, guides and hooks (`/api/admin/plugins/<id>/…`,
  `/api/public/plugins/<id>/…`); that wiring is the next step.
- Next extension points, in the order the news site needs them: public forms, blocks, themes,
  jobs, schema screens, samples. External-login providers wait for the gallery repo.
- Item trash and revisions are not built yet, so items cannot be deleted. Update 2026-12-22: the trash is
  built (ADR 0077), and so are older versions (ADR 0079).
