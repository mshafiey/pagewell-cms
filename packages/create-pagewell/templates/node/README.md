# {{name}}

A website made with [Pagewell](https://github.com/mshafiey/pagewell-cms): an MCP-first CMS.

## Run it on this computer

```sh
npm run dev
```

It prints the site's address and, the first time, a one-time link to make the owner account.
Open the admin at `/admin`. Connect your AI assistant to `/mcp`: it can write drafts, and you
publish them in the admin.

## Deploy

`pagewell.config.ts` says where the site runs: `platform: "node"` (any host with Node 22.18+).
Set these environment variables on the host (never commit them):

| Name                | Required | What it is                                                         |
| ------------------- | -------- | ------------------------------------------------------------------ |
| `NODE_ENV`          | yes      | `production`                                                       |
| `PAGEWELL_SECRET`   | yes      | 32+ random bytes, e.g. `openssl rand -base64 32`; keep it the same |
| `PUBLIC_URL`        | yes      | The site's https address, e.g. `https://example.com`               |
| `PORT`              | no       | Default `3000`                                                     |
| `PAGEWELL_DATA_DIR` | no       | Database, media and backups. Default `./data`; back it up          |

`npx pagewell doctor` checks them: it prints only `set` or `missing`, never a value.
A start command for a host (`pagewell start`) comes in a later 0.x release: it needs the bot
check on sign-in first.

## Commands

| Command                    | What it does                                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `npx pagewell migrate`     | Applies pending database migrations                                                                                                      |
| `npx pagewell jobs run`    | Runs the background jobs once (when your host schedules them)                                                                            |
| `npx pagewell setup-link`  | A new one-time link to make the owner account, while none exists                                                                         |
| `npx pagewell reset-owner` | Lost the owner password and recovery codes: a one-time link (15 minutes) to set a new one. Run it where the site's data and settings are |

Rules for AI agents working in this folder: [AGENTS.md](AGENTS.md).
