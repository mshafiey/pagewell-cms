# Spec 001: Pagewell CMS core v1

## Goal

An MCP-first headless CMS core, published as `@pagewell/*` npm packages. An owner's AI
writes drafts over MCP, a person approves them in the admin panel, and visitors see pages
rendered live from published rows only. The core knows no hosting platform: adapters run
it on Node first and on Cloudflare second. Tested code from an earlier private codebase
is ported piece by piece, cleaned and reviewed. Design: `docs/architecture.md`.

## User stories

- As a site owner, I want my AI assistant to write drafts of posts and pages, so that I
  only check and approve instead of writing everything myself.
- As a site owner, I want to approve every draft in the admin panel, so that nothing goes
  live without my yes.
- As a visitor, I want fast public pages in my language (RTL or LTR), so that I can read
  the site on any device.
- As a developer, I want `npm create pagewell` and `npm run dev`, so that I have a working
  site with admin and MCP in a few minutes.
- As a developer, I want to run the same site on Node or on Cloudflare, so that I can pick
  the host that fits my budget.
- As a plugin author, I want a versioned plugin contract, so that I can add content types,
  routes and MCP tools without forking the core.
- As an owner without email, I want to get back into my site with recovery codes or a
  hosting reset, so that a lost password does not lock me out.
- As a contributor, I want clear rules and green checks on every PR, so that I know my
  change is safe to merge.

## Acceptance criteria

- Given an AI client with a valid MCP token, When it calls a tool to publish, delete or
  change settings, Then the core refuses it and writes nothing (ADR 0007).
- Given an AI client, When it creates a draft, Then the draft is stored with an audit row
  marked "via AI" and the reply holds a review link for a person.
- Given a draft and a published version of a page, When a visitor opens the page, Then
  only the published version is rendered (ADR 0008).
- Given any input to an API, MCP tool or form, When it is not valid for its Zod schema,
  Then it is refused with a clear error and never stored or rendered raw (ADR 0009).
- Given a fresh project, When `npm run dev` starts, Then it runs on Node with a local
  SQLite file and prints a one-time setup link (30 minutes, single use) to make the owner.
- Given the first setup, When the owner is made, Then 10 one-time recovery codes are shown
  once and only their hashes are stored.
- Given hosting access, When the reset command runs, Then it prints a reset link that
  works once for 15 minutes; any reset ends all sessions and is written to the audit log.
- Given a plugin, When it asks for a one-time login link for a linked external identity,
  Then the core issues a signed, single-use link (about 10 minutes) and logs it.
- Given the same seed data, When the test suite runs on the Node driver and on local D1,
  Then the database contract suite passes on both (ADR 0005).
- Given a scheduled job, When it runs twice or after a missed run, Then the result is the
  same (jobs are idempotent and catch up).
- Given the Cloudflare adapter, When the budget check runs, Then the Worker is < 2.5 MB
  gzip, < 10 ms CPU and < 50 database queries per request.
- Given a pull request, When CI runs, Then types, lint, tests, build, public API, size,
  clean words, licence scan, secret scan, CodeQL and dependency review are green.
- Given a core package, When it is built, Then it has no `node:*` import, no Worker type
  and no adapter import below `server` (lint rule).
- Given any UI or rendered page, When the language is RTL, Then layout uses logical CSS
  properties and no rule names a language (ADR 0010).

## Out of scope

- Business-type features (for example news sections, tip forms or gallery content). They live in
  separate business repos as plugins.
- Hosting operator tools: onboarding CLI, customer files, deploy workflows.
- Postgres, S3 storage and SMTP email in v1 (added only on a real need).
- A plugin sandbox. Plugins run with full trust; the docs say so.
- Passkeys for owner reset (maybe later).

## Open questions

- How live sites of the earlier codebase move to the new baseline migration (parity suite
  first, then one data move per site; the move script is not planned yet).
- Must an npm package exist before a trusted publisher can be added? Check before P20.

---

# Plan

- Parts: layers from the inside out (ADR 0006): `schemas`, `i18n` → `render` → `core`
  (services, repos, ports, plugin registry) → `samples`, `knowledge`, `mcp` → `server` (Hono) →
  `adapter-node`, `adapter-cloudflare`. Plus `admin` (static Angular SPA), `cli`,
  `create-pagewell`, `plugin-sdk`. Ports (ADR 0004): `Db`, `Storage`, `Kv`, `PageCache`,
  `Background`, `Scheduler`, `RateLimiter`, `Captcha`, `EmailSender`, `Assets`, `Clock`,
  `Ids`, bundled in one `Platform` object.
- Tests: Vitest unit tests come with each piece; core tests run on the Node SQLite test
  driver (no `wrangler`); a database contract suite runs on `node:sqlite` and on local D1;
  HTML snapshot tests for the default sites in one RTL and one LTR locale; HTTP contract
  tests with fakes; Playwright E2E on adapter-node from P16; parity tests against the
  earlier codebase before any live site moves.
- Risks: `node:sqlite` is still experimental (one small driver file + contract suite);
  D1 and Node SQLite drift (contract suite on both); plugin bundles push the Worker over
  free-plan limits (split entry points, budget check per plugin); plugin migrations clash
  with core tables (prefix rule, `pw_*` reserved); route clashes between plugins and page
  slugs (registry check); draft data leaking into themes (published-only reader + SDK tests).
- ADRs needed: public API snapshot check (P0 follow-up); database baseline and batch
  semantics (P6); roles and permissions (P7); `hono/html` in render (P14); MCP protocol versions
  (P15); `Platform` ports final shape (P16/P17); plugin contract v2 and content store (P19);
  project config and CLI (P20); `1.0.0` criteria (after P21).

# Tasks (1 task = 1 PR)

Each piece: new design first, then the tested code that fits; each file read and cleaned
before it lands; `pnpm check` green; package builds to `.js` + `.d.ts`; changeset added;
clean-words check passes.

- [x] P0: Repo skeleton — done when: first commit on `main`, CI green.
- [x] P1: `@pagewell/i18n` (locales, normalize, slugify, dates) — done when: tests green
      with Persian and English cases; size budget set.
- [x] P2: `@pagewell/schemas` base (common, rich text, embed, media, user, auth, audit) —
      done when: tests green; `zod` is the only dependency.
- [x] P3: `@pagewell/schemas` content and site (pages, posts, blocks, menus, theme,
      settings, review, MCP) — done when: tests green; no business-type words.
- [x] P4: `@pagewell/render` pure renderer (rich text, markdown, embeds,
      theme engine) — done when: render tests green; no `core` dependency.
- [x] P5: Core kernel and port types — done when: `@pagewell/core/ports` exports all
      port types and in-memory fakes, tested.
- [x] P6: Database schema, baseline migration, test driver — done when: a test opens an
      in-memory database with all tables and a guarded batch rolls back, with no `wrangler`.
- [x] P7: Permissions and roles — done when: role tests green, including "AI cannot
      publish, delete or change settings".
- [x] P8: Modules `settings`, `audit`, slugs, `trash`, old rows — done when: module tests
      green on the Node test driver; queries per request recorded. Old rows: a fresh install
      has none, so nothing was ported; the data-move script converts them.
- [x] P9: Modules `users`, `auth` (password, links, TOTP, setup link, recovery codes,
      hosting reset, external login link), `oauth` — done when: tests green; email and
      captcha only through ports; reset ends all sessions in a test. Every user has a
      username, email is optional (ADR 0018); external link (ADR 0019); passkeys kept.
- [x] P10: Modules `media`, `pages`, `posts`, `taxonomy`, `menus`, `redirects` — done
      when: tests green; storage only through the `Storage` port; revisions tested.
      Come with their callers: the upload link (P15), file serving (P16), scheduled publish (P11),
      review-note sync and the sandbox guard (P12).
- [x] P11: Modules `search`, `seo`, `forms` (contact, newsletter), `public`, `live` —
      done when: tests green; `core/public` reads published rows only. Scheduled publish
      covers posts and pages; the old blocks-as-rich-text fallback was not ported.
- [x] P12: Modules `proposals`, `approvals`, `review`, site draft and setup, `business`,
      `backup`; then blocks, widgets and sandbox samples (personal, company) — done when:
      tests green; AI proposals stay drafts only; samples checked for real names.
      Part A done: `business` (profile draft, send back), AI notes (send-back sync), `review`
      (one or many drafts, withdraw), the site preview with apply and the content guard
      (ADR 0021), `proposals`, `approvals`, site setup (name, languages, starting pages; samples
      through a given starter) and `backup`.
      Part B done: pages guide (regenerated from the cleaned block list), page outline, site
      texts, sandbox with the personal and company samples in list form (ADR 0022; since ADR 0071
      in `@pagewell/samples`). Samples checked file by file: a personal name, an email, a business name and a street address
      were replaced with made-up ones; photos are Pexels stock with no names.
- [x] P13: `@pagewell/knowledge` — done when: tests green; texts generic; plugin texts
      come from plugins.
- [x] P14: `@pagewell/render` page renderer — done when: HTML snapshot tests green for
      the personal and company sites in one RTL and one LTR locale.
      The pure page renderer lives in `render` (themed page, starter theme, platform parts,
      brand, pick mode, route data from given rows) with its own HTML tag instead of
      `hono/html` (ADR 0023). Core's public side reads the rows for it (`buildSiteView`,
      `livePageData`, `buildSiteData`); the home pages of both samples in `fa` and `en` are
      file snapshots.
- [x] P15: `@pagewell/mcp` (transport-free JSON-RPC handler, core tools) — done when:
      tool tests with fakes green; "AI tool cannot publish" test passes.
      Part A done: `createMcpServer` with the stateless `2026-07-28` revision and the handshake
      revisions (ADR 0024); tools for posts, pages, review, proposals, Business and voice, notes
      and guides; the drafts-only test.
      Part B done: media tools with the upload link moved into core, website and theme tools,
      `get_site_data` and `preview_theme` through a renderer the server passes in (`McpRender`),
      and a test that every tool the guides name is registered.
- [x] P16: `@pagewell/server` (admin API, `/mcp`, OAuth, public app) — done when: HTTP
      contract tests green with fakes; public app imports only `core/public` (lint).
      Part A done: the admin API app with sign-in (password, links, recovery code, setup link),
      second factor, account, people, settings and audit; request info and HTTP rules (ADR 0025).
      Part B done: content, structure, media, review, site preview, setup, sandbox and export routes;
      OAuth for AI apps, `/mcp` with the stateless revision's headers, upload links and media files.
      Part C done: the public app (live pages, page cache, feeds, `/api/public`, page CSP),
      previews and `McpRender`, `runJobs`, `createServer` on one host, the biggest-site query budget.
- [x] P17: `@pagewell/adapter-node` (`node:sqlite`, disk storage, timer jobs,
      `@hono/node-server`) — done when: E2E starts the server on Node and passes a smoke run.
      The SSRF guard of URL fetches (media from an https address) also blocks private and
      loopback addresses after DNS resolution.
- [x] P18: `@pagewell/admin` — done when: login, page edit and draft approval pass E2E
      on adapter-node. The OAuth consent page is at `/admin/oauth/authorize`. Later: the section
      designer with blank-section templates, the captcha widget, email-link screens and the
      sample photos.
- [x] P19: Plugin contract v2, `plugin-sdk`, `plugin-analytics` — done when: the example
      plugin adds a content type, a route and an MCP draft tool, with SDK tests green.
      ADR 0029: content types in a generic core item store, private data in the plugin's own
      `<prefix>_*` tables; guards wrapped by the registry; `@pagewell/plugin-sdk/testing`.
      `@pagewell/server` mounts them at `/api/admin/plugins/<id>` and `/api/public/plugins/<id>`,
      with plugin MCP tools, guides and hooks; adapter-node applies plugin migrations at start.
- [x] P19B: Plugin extension points for business repos — done when: an example plugin uses each
      point, with SDK tests green. In order, one small PR each: public forms (ADR 0030), blocks
      (ADR 0031), themes (ADR 0032), jobs (ADR 0033); then schema screens and samples.
      The FAQ example plugin (`packages/plugin-sdk/src/faq-example.test-utils.ts`) uses all six:
      `sdk.test.ts` tests its form, block, theme and job, `screen-fields.test.ts` its screen, and
      `seo-check.test.ts` loads its samples. The points added later have their own test plugins.
      Done: blocks (`blocks.add`, drawn by the theme while the plugin is on); themes (`themes.add`;
      `POST …/themes/<name>` puts one in the site preview); jobs (`jobs.add`, `run` or `week` tier of
      `runJobs`, only while the plugin is on); public forms (`forms.public`, core guards, entries in
      the plugin's own table; `purgeFormEntries` for a job); schema screens (`screens.add` with
      `screenFields`, a generic list and form in the admin, ADR 0036; list and group inputs, ADR 0045); own pages in the admin's frame (`admin.page`, ADR 0102); sandbox samples (`samples.add`, loaded
      with the sample site while the plugin is on, ADR 0037; core pages and posts with `samples.pages` and `samples.posts`, ADR 0054). page-head tags (`head.add`, allow-listed tags, declared hosts in the page CSP, ADR 0038;
      a plugin's own `scripts`, served by the site, ADR 0081; `plugin-analytics` adds the Cloudflare counter, and Google Analytics after consent); settings (`settings` with defaults, core
      `GET`/`PUT …/settings` for `settings:manage`, `readPluginSettings`, a form at
      `/apps/<id>/settings`, ADR 0039); public pages (`page` on a content type: item and list pages
      drawn by the theme, published only, opt-in sitemap and search, rebuilt by the search job, ADR 0042; a `filter` from settings, ADR 0046; lists a visitor narrows, ADR 0106); a form's own switch
      and hourly limit (`enabledBy` a boolean setting, `perHour` 1 to 5, ADR 0043) and a switch per optional field (`fieldsEnabledBy`, ADR 0089); the AI's design
      tools list the blocks and themes of plugins that are on (`description` and `sample`, ADR 0044);
      block-data loaders (`load` on a block reads published posts and items when drawn, 6 reads a
      page, ADR 0047); post drafts from plugin data (`createPostDraft`, drafts only, ADR 0048);
      form inboxes (`inbox` on `forms.public`: statuses, core routes, an admin screen, ADR 0050;
      `claimInboxEntry` and `draftFromInboxEntry` claim an entry once and link its draft, ADR 0055);
      visitor photos with a form (`photos`: checked, stripped, private plugin storage, shown in the
      form's inbox to people with the photo permission, ADR 0051); plugin fields on posts
      (`postFields.add`, people save them, `get_post` shows them, ADR 0052; live post pages and the
      structured-data hook get them, ADR 0056; `perLocale: true` keeps one value per
      translation, ADR 0059).
- [x] P19C: Trash and older versions for plugin items (left open by ADR 0029).
      Done: the trash, in core and on the app screens of the admin panel (ADR 0077).
      Older versions: the last 20 per item, in core and on the same app screens (ADR 0079).
- [x] P19D: Rules of a content type — done when: a type can refuse a publish with a reason and name fields that
      only the plugin's code writes, and both hold on every way in, also the generic admin screens (ADR 0080).
- [x] P20: `create-pagewell` + `@pagewell/cli` (`dev`, `doctor`, `migrate`, owner reset,
      jobs run) — done when: a generated project starts with `npm run dev`; `doctor` prints
      only "set" or "missing"; first `0.x` release.
      `@pagewell/assets` ships the page scripts (`ui.js`, `forms.js`), a default icon and the OFL fonts;
      `pagewell dev` and `build` put the project's `assets/` over it (ADR 0076). It ships no
      sample photos: a site or a plugin brings its own (ADR 0066).
      `pagewell start` runs a site on a Node host in production mode (ADR 0078).
- [x] P21: `@pagewell/adapter-cloudflare` + budget check — done when: the contract suite
      passes on local D1 and the budget check is green.
      ADR 0035: one Worker (0.48 MB gzip with a plugin); migrations as files for
      `wrangler d1 migrations apply` (`pagewell build`), checked per isolate; `create-pagewell
      --platform cloudflare`. Not yet: the first owner on Cloudflare, `doctor` for Worker settings.
- [x] Guest preview links — done when: a person with edit rights shares one draft post, page or
      plugin item (of a type with a public page, ADR 0042) with a guest by a secret link (hashed,
      ends, revocable, no AI tool), tests green. ADR 0041.
- [x] Guest answer links — done when: a preview link can ask the guest for one answer (approve or ask
      for changes, optional plain-text note), single use even when sent twice at once, kept after the
      link ends, read by the owner in the admin and by the AI through `list_guest_answers`, heard by
      plugins through `preview_link:answered`, tests green. ADR 0061.
