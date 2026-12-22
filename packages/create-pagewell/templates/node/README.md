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

| Name                    | Required | What it is                                                                                                                                                                   |
| ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`              | yes      | `production`, so that the other commands use these settings too                                                                                                              |
| `PAGEWELL_SECRET`       | yes      | 32+ random bytes, e.g. `openssl rand -base64 32`; keep it the same                                                                                                           |
| `PUBLIC_URL`            | yes      | The site's https address, e.g. `https://example.com`                                                                                                                         |
| `TURNSTILE_SITE_KEY`    | yes      | The bot check on sign-in and forms: a free Cloudflare Turnstile widget for your host name                                                                                    |
| `TURNSTILE_SECRET_KEY`  | yes      | The secret key of the same widget                                                                                                                                            |
| `PORT`                  | no       | Default `3000`                                                                                                                                                               |
| `PAGEWELL_DATA_DIR`     | no       | Database, media and backups. Default `./data`; back it up                                                                                                                    |
| `PAGEWELL_PROXY_HEADER` | no       | Behind a reverse proxy: the header it sets to the visitor's address, e.g. `x-forwarded-for`. Without it all visitors share one rate limit. Never set it without such a proxy |

`npx pagewell doctor` checks them: it prints only `set` or `missing`, never a value.

Then run `npm start` (`pagewell start`). It applies pending database migrations and serves plain http on
`PORT`, so put a reverse proxy with https in front. It takes its settings from the environment only: your
local `.env` is not read. The first time, run `npx pagewell setup-link` in a terminal of the host for the
one-time link to make the owner account.

## Commands

| Command                    | What it does                                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `npx pagewell migrate`     | Applies pending database migrations                                                                                                      |
| `npx pagewell jobs run`    | Runs the background jobs once (when your host schedules them)                                                                            |
| `npx pagewell setup-link`  | A new one-time link to make the owner account, while none exists                                                                         |
| `npx pagewell reset-owner` | Lost the owner password and recovery codes: a one-time link (15 minutes) to set a new one. Run it where the site's data and settings are |

Rules for AI agents working in this folder: [AGENTS.md](AGENTS.md).
