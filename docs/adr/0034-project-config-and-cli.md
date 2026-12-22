# 0034 Project config and the pagewell command

- Status: proposed
- Date: 2026-12-20

## Context

A developer should get a working site with `npm create pagewell@latest my-site` and
`npm run dev`, and an AI agent should be able to run the same commands with no prompt. The
project must say where it runs, and a deploy needs a few secrets that must never be printed.

## Options

1. A JavaScript config and a CLI library: a dependency and a build step for no real gain.
2. `pagewell.config.ts` run by Node's type stripping, `node:util` `parseArgs`, settings from
   the environment: no new dependency; needs Node 22.18.

## Decision

- The project holds `pagewell.config.ts` with `platform` (only `"node"` until the Cloudflare
  adapter) and `plugins`. The CLI checks it with Zod. It never holds a secret.
- Settings come from the environment over the project's `.env`: `PAGEWELL_SECRET` and
  `PUBLIC_URL` (required with `NODE_ENV=production`), `PORT`, `PAGEWELL_DATA_DIR`.
- `doctor` prints only `set` or `missing` for each setting: never a value, length or part.
- `dev` always runs locally on `http://localhost:<port>`. Without a secret it makes one and keeps it in the
  data folder (`local-secret.key`, readable by its owner only), because stored passwords need the same one
  after a restart; production never reads that file. `create-pagewell` writes one random local secret to the
  gitignored `.env`.
- `reset-owner` prints the hosting reset link (core's `createHostResetLink`) to the terminal of
  someone with host access; the generated project's AI rules deny it to agents.
- `reset-owner` prints the hosting reset link (core's `createHostResetLink`) to the terminal of
  someone with host access; the generated project's AI rules deny it to agents.
- `create-pagewell` asks nothing: with one platform there is no question to ask.
- The generated project ships `AGENTS.md` (strict rules: drafts only through MCP, never read
  `.env*` or `data/`), `CLAUDE.md` importing it, and `.claude/settings.json` enforcing them.

## Consequences

- No dependency besides `zod`, already used by the schemas.
- A production start command on Node waits for a real bot check on sign-in (done in ADR 0078).
- The Cloudflare adapter adds a platform value, its files and a question in `create-pagewell`.
