# Pagewell

An MCP-first CMS core: your AI writes drafts, you approve, visitors see live pages.

[![ci](https://github.com/mshafiey/pagewell-cms/actions/workflows/ci.yml/badge.svg)](https://github.com/mshafiey/pagewell-cms/actions/workflows/ci.yml)
[![License: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg)](LICENSE)

> **Status: early, not ready for production.** The design is written down; the packages are
> being built one at a time. Nothing is published to npm yet.

## What it is

Pagewell is a headless CMS you install from npm and run on your own hosting:

- **MCP first.** An owner's AI assistant connects over MCP and creates drafts of pages,
  posts and media. It can never publish, delete or change settings.
- **People approve.** Every change goes live only after a person approves it in the admin panel.
- **Live public pages.** Visitors see pages rendered on each request from published content only.
- **Runs anywhere.** The core has no platform code. Adapters run it on Node (a computer,
  Docker, a VPS) or on Cloudflare Workers.
- **Right-to-left ready.** Styling and language handling work for RTL and LTR sites alike.

## Packages

Planned packages, all under the `@pagewell` npm scope and released together with one version:

| Package                            | Purpose                                                        |
| ---------------------------------- | -------------------------------------------------------------- |
| `@pagewell/schemas`                | Zod schemas and types: the single source of truth              |
| `@pagewell/i18n`                   | Locales, text normalization, Jalali and Gregorian dates        |
| `@pagewell/render`                 | Pure HTML renderer, shared by the server and the admin preview |
| `@pagewell/core`                   | Services, permissions, hooks, plugin registry, port types      |
| `@pagewell/knowledge`              | Texts the owner's AI reads: MCP instructions and guides        |
| `@pagewell/mcp`                    | MCP tools and a stateless JSON-RPC handler                     |
| `@pagewell/server`                 | Hono apps: admin API, `/mcp`, OAuth, public site               |
| `@pagewell/admin`                  | Prebuilt admin panel (static files)                            |
| `@pagewell/adapter-node`           | Run on Node with a SQLite file                                 |
| `@pagewell/adapter-cloudflare`     | Run on Cloudflare Workers with D1, R2 and KV                   |
| `@pagewell/cli`, `create-pagewell` | Project generator and site commands                            |
| `@pagewell/plugin-sdk`             | What a plugin imports                                          |

How they fit together: [docs/architecture.md](docs/architecture.md).
Why they look this way: [docs/adr/](docs/adr/README.md).

## Quick start

Once the first `0.x` release is on npm, a new site on Node takes two commands:

```sh
npm create pagewell@latest my-site
cd my-site && npm run dev
```

`npm run dev` prints the site's address and a one-time link to make the owner account.

To work on this repository:

```sh
corepack enable
pnpm install
pnpm check
```

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: every
change starts from an issue or an ADR, and outside contributions need a signed
[CLA](CLA.md). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Please do not open a public issue for a security problem. See [SECURITY.md](SECURITY.md).

## License

Pagewell is licensed under the [GNU Affero General Public License v3.0 only](LICENSE)
(`AGPL-3.0-only`). Contributions are accepted under the [CLA](CLA.md), which lets the project
offer other licences later, for example a commercial licence.
