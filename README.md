<div align="center">

# Pagewell

**An MCP-first CMS core: your AI writes drafts, you approve, visitors see live pages.**

[![ci](https://github.com/mshafiey/pagewell-cms/actions/workflows/ci.yml/badge.svg)](https://github.com/mshafiey/pagewell-cms/actions/workflows/ci.yml)
[![License: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg)](LICENSE)
![Node 22.18+](https://img.shields.io/badge/node-%E2%89%A522.18-informational.svg)
![TypeScript](https://img.shields.io/badge/types-TypeScript-informational.svg)

[Why Pagewell](#why-pagewell) · [Features](#features) · [Quick start](#quick-start) ·
[Build a plugin](#build-a-plugin) · [Architecture](docs/architecture.md) ·
[Make a website](docs/make-a-website.md) ·
[Decisions](docs/adr/README.md) · [Contributing](#contributing)

</div>

> [!NOTE]
> **Status: early, not ready for production.** The core packages are built and tested in this
> repository, but nothing is published to npm yet. APIs can still change before `1.0`.

## Why Pagewell

Most CMSs were built for people typing into forms. Pagewell is built for the way many site
owners work today: they ask an AI assistant to write, and they decide what goes live.

- **MCP first.** The owner's AI assistant connects over the
  [Model Context Protocol](https://modelcontextprotocol.io) and creates drafts of pages, posts
  and media. It can **never** publish, delete or change settings. The check lives in the core
  services, not in the prompt.
- **People approve.** Every change goes live only after a person approves it in the admin panel.
  Changes made by the AI are marked in the audit log.
- **Runs where you want.** The core has no platform code. Adapters run the same site on
  **Node** (a laptop, Docker, a VPS) with one SQLite file, or on **Cloudflare Workers** within
  the free plan.
- **Every language, both directions.** Right-to-left and left-to-right sites work alike. No rule
  in the code names a language; it asks the site's own list of locales.
- **Extend without forking.** Plugins add content types, public pages, MCP tools, blocks, themes,
  forms and jobs through a versioned contract.
- **Found by search engines and AI.** Sitemap, `robots.txt`, `llms.txt`, feeds and structured
  data come with every site, with no setup.

## How it works

```mermaid
flowchart LR
    AI["Owner's AI assistant"] -- "MCP: drafts only" --> MCP
    Owner["Owner / editors"] -- "review and approve" --> Admin["Admin panel"]
    Admin -- "admin API" --> API
    Visitor["Visitors"] -- "HTTP" --> Public

    subgraph Server["@pagewell/server"]
        MCP["/mcp"]
        API["/api/admin"]
        Public["Public site"]
    end

    MCP --> Core
    API --> Core
    Public -- "published rows only" --> Core

    subgraph Core["@pagewell/core"]
        Services["Services, permissions, hooks"]
        Plugins["Plugin registry"]
        Ports["Ports: Db, Storage, Kv, Cache, Scheduler, ..."]
    end

    Ports --> Node["adapter-node: SQLite file, disk"]
    Ports --> CF["adapter-cloudflare: D1, R2, KV"]
```

The core talks to the outside only through small **ports** (TypeScript interfaces). An adapter
fills them for one platform. Full design, layers and request flows:
[docs/architecture.md](docs/architecture.md).

## Features

- **Content:** pages, posts, media, categories and tags, menus, redirects, trash with restore,
  scheduled publishing, full-text search.
- **Page designer:** blocks and themes, with the same pure renderer in the admin preview and on
  the live site.
- **AI tools over MCP:** read the site, write drafts, upload photos to drafts, propose changes,
  and send work for review with a link for the person who approves it.
- **Review flow:** drafts, review notes, guest preview links for one draft, and an audit log.
- **Accounts:** owner setup with a one-time link, recovery codes, a hosting reset command, roles
  and permissions in code, OAuth with PKCE for AI clients. No email server needed.
- **Public site:** rendered live on each request from published content, page cache, strict
  security headers and CSP, visitor forms behind a bot check and rate limits.
- **SEO and GEO:** sitemap, `robots.txt`, `llms.txt`, RSS feeds, structured data (JSON-LD) and
  per-page meta tags.
- **Languages:** many locales per site, RTL and LTR, text normalization, Jalali and Gregorian
  dates.
- **Plugins:** content types, public pages, admin screens from a schema, MCP tools, guides for
  the AI, blocks, themes, settings, forms, jobs and sample content.

## Quick start

### Work on the core

You need **Node 22.18 or newer**. The pnpm version comes from `packageManager` through Corepack.

```sh
git clone https://github.com/mshafiey/pagewell-cms.git
cd pagewell-cms
corepack enable
pnpm install
pnpm check      # typecheck + lint + unit tests
```

### Run a local site from source

This is the short way to look at the core. To make a real site, follow
[Make a website with Pagewell](docs/make-a-website.md).

Build the packages once, then start a site in an empty folder next to the repository:

```sh
pnpm build
mkdir ../my-site && cd ../my-site
echo 'export default { platform: "node", plugins: [] };' > pagewell.config.ts
node ../pagewell-cms/packages/cli/dist/bin.js dev
```

`dev` serves the site, `/admin` and `/mcp` on `http://localhost:3000`, keeps its data in
`./data`, and prints a one-time link to make the owner account. Connect your AI assistant to
the `/mcp` address after you sign in.

### After the first npm release

Once `0.x` is on npm, a new site takes two commands
(see [create-pagewell](packages/create-pagewell/README.md)):

```sh
npm create pagewell@latest my-site
cd my-site && npm run dev
```

Add `-- --platform cloudflare` to make a Cloudflare Workers project instead.

### Other commands

| Command         | What it does                                                          |
| --------------- | --------------------------------------------------------------------- |
| `pnpm build`    | Build all packages and the admin app                                  |
| `pnpm test`     | Unit tests (Vitest)                                                   |
| `pnpm test:e2e` | Browser tests on a real site (after `pnpm build`; needs Chromium)     |
| `pnpm budget`   | Cloudflare Worker size check (after `pnpm build`)                     |
| `pnpm verify`   | Everything CI runs: check, build, size, budget and a dependency audit |
| `pnpm format`   | Format with Biome                                                     |

## Build a plugin

A plugin adds features without changing the core. It imports `@pagewell/plugin-sdk`:

```ts
import { definePlugin, saveItemDraft } from "@pagewell/plugin-sdk";
import { LocaleSchema, SlugSchema } from "@pagewell/schemas";
import { z } from "zod";

const Fields = z.strictObject({ question: z.string().min(1), answer: z.string().min(1) });

export const faq = definePlugin({
  id: "faq",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: {
    name: "Questions and answers",
    what: "Common questions.",
    adds: "a questions list.",
    icon: "help",
  },
  permissions: [
    { permission: "faq:edit_draft", roles: ["owner", "admin", "editor", "ai_assistant"] },
    { permission: "faq:publish", roles: ["owner", "admin", "editor"] },
  ],
  setup(ctx) {
    const question = ctx.contentTypes.register({
      name: "question",
      label: "Questions",
      fields: Fields,
      edit: "faq:edit_draft",
      publish: "faq:publish",
    });
    // The owner's AI can draft questions; a person publishes them.
    ctx.mcp.tool({
      name: "create_question_draft",
      description: "Drafts a question with its answer. A person publishes it.",
      input: z.strictObject({ locale: LocaleSchema, slug: SlugSchema, ...Fields.shape }),
      permission: "faq:edit_draft",
      handler: ({ locale, slug, ...data }, { deps, actor }) =>
        saveItemDraft(deps, actor, question, { locale, slug, data }),
    });
  },
});
```

Then list it in `pagewell.config.ts`: `plugins: [faq]`. Public pages, blocks, themes, settings,
forms and jobs are in the [plugin SDK guide](packages/plugin-sdk/README.md). A real first-party
example is [`plugins/analytics`](plugins/analytics/README.md).

## Project layout

All packages use the `@pagewell` scope and are released together with one version.

| Package                                                       | What it does                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------- |
| [`schemas`](packages/schemas/README.md)                       | Zod schemas and types: the single source of truth              |
| [`i18n`](packages/i18n/README.md)                             | Locales, text normalization, slugs, Jalali and Gregorian dates |
| [`render`](packages/render/README.md)                         | Pure HTML renderer, shared by the server and the admin preview |
| [`core`](packages/core/README.md)                             | Services, permissions, hooks, plugin registry, port types      |
| [`samples`](packages/samples/README.md)                       | The sample sites an owner can try in the sandbox               |
| [`knowledge`](packages/knowledge/README.md)                   | What the owner's AI reads: MCP instructions and guides         |
| [`mcp`](packages/mcp/README.md)                               | MCP tools and a stateless JSON-RPC handler                     |
| [`server`](packages/server/README.md)                         | Hono apps: admin API, `/mcp`, OAuth, public site               |
| [`admin`](packages/admin/README.md)                           | Prebuilt Angular admin panel (static files)                    |
| [`assets`](packages/assets/README.md)                         | Fonts and small scripts for live pages                         |
| [`adapter-node`](packages/adapter-node/README.md)             | Run on Node with a SQLite file                                 |
| [`adapter-cloudflare`](packages/adapter-cloudflare/README.md) | Run on Cloudflare Workers with D1, R2 and KV                   |
| [`cli`](packages/cli/README.md)                               | The `pagewell` command: `dev`, `doctor`, `migrate`, `jobs run` |
| [`create-pagewell`](packages/create-pagewell/README.md)       | Project generator: `npm create pagewell`                       |
| [`plugin-sdk`](packages/plugin-sdk/README.md)                 | What a plugin imports, plus test helpers                       |
| [`plugins/analytics`](plugins/analytics/README.md)            | First-party plugin: visitor numbers                            |

`docs/` holds the [architecture](docs/architecture.md), the [spec](docs/spec.md) and the
[decision records](docs/adr/README.md). `e2e/` holds browser tests against a real Node site.

## Principles

These rules are checked by code, lint rules and tests, not only by review:

1. **AI writes drafts only.** MCP tools create and edit drafts. Publishing, deleting and
   settings need a person ([ADR 0007](docs/adr/0007-ai-drafts-only.md)).
2. **Public pages read published rows only**, through a separate read-only API
   ([ADR 0008](docs/adr/0008-published-only-public-rendering.md)).
3. **All input is validated with Zod.** Raw user HTML is never stored or rendered
   ([ADR 0009](docs/adr/0009-validation-with-zod.md)).
4. **No platform code in core.** Core talks to the world through ports
   ([ADR 0004](docs/adr/0004-ports-and-adapters.md)).
5. **RTL-safe by default, and no rule names a language.** Styling uses logical properties;
   language rules ask the site's locale list
   ([ADR 0010](docs/adr/0010-rtl-safe-styling-and-no-hard-coded-language.md)).
6. **Budgets are tests.** On Cloudflare a Worker stays under 2.5 MB gzip and a request under
   50 database queries.
7. **Released migrations never change.** A fix is a new migration.
8. **Business features live in plugins**, not in core. Small files, few dependencies.

## Decisions

Every design choice is written down as a short Architecture Decision Record (ADR) in
[`docs/adr/`](docs/adr/README.md): what was decided, why, and what it costs. Start with
[0003 MCP-first scope](docs/adr/0003-mcp-first-scope.md) and
[0004 ports and adapters](docs/adr/0004-ports-and-adapters.md).

## Contributing

Contributions are welcome once the CLA bot is live, which is coming soon. Until then, issues
and ideas are very welcome.

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: bigger changes start from an issue or an ADR,
each pull request has one topic, and outside contributions need a one-time signed
[CLA](CLA.md) (based on the Harmony individual agreement). Please follow the
[Code of Conduct](CODE_OF_CONDUCT.md). AI coding agents read [AGENTS.md](AGENTS.md).

## Security

Please do not open a public issue for a security problem. Report it privately as described in
[SECURITY.md](SECURITY.md).

## License

Pagewell is licensed under the [GNU Affero General Public License v3.0 only](LICENSE)
(`AGPL-3.0-only`). You may use it for free, also commercially. If you change the core and let
others use it over a network, you must offer them your changed source.

Contributions are accepted under the [CLA](CLA.md), which lets the project offer other
licences later, for example a commercial licence
([ADR 0002](docs/adr/0002-licence-agpl-and-cla.md)). For commercial licensing questions,
contact the maintainer.

## Maintainer

Pagewell is designed and maintained by [`mshafiey`](https://github.com/mshafiey).
