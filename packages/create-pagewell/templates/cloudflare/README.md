# {{name}}

A website made with [Pagewell](https://github.com/mshafiey/pagewell-cms): an MCP-first CMS,
running on Cloudflare Workers (D1, R2, KV) within the free plan.

## Run it on this computer

```sh
npm run dev
```

It writes `public/` and `migrations/`, applies the migrations to a local D1 database and starts
`wrangler dev` on `http://localhost:8787`. The first time, run `npx pagewell setup-link --local` in a second terminal and
open its link to make the owner account. Then open the admin at `/admin`. Connect your AI assistant to
`/mcp`: it can write drafts, and you publish them in the admin.

## Deploy

`pagewell.config.ts` says where the site runs: `platform: "cloudflare"`. Once, with your own
Cloudflare account (`npx wrangler login`):

1. Make the database, the bucket and the KV namespace, and put their ids in `wrangler.jsonc`:
   `npx wrangler d1 create {{name}}`, `npx wrangler r2 bucket create {{name}}-media`,
   `npx wrangler kv namespace create KV`.
2. Set `PUBLIC_URL` (and `TURNSTILE_SITE_KEY`) under `vars` in `wrangler.jsonc`.
3. Set the secrets; each command asks for the value, which never goes in a file:
   `npx wrangler secret put PAGEWELL_SECRET` and `npx wrangler secret put TURNSTILE_SECRET_KEY`.

Then `npm run deploy` builds, applies pending migrations to D1 and deploys the Worker.

After the first deploy, `npx pagewell setup-link --remote` prints a one-time link to make the owner account on your live
site. Open it within 30 minutes. Lost the password later? `npx pagewell reset-owner --remote`.

| Name                   | Kind   | Required | What it is                                                         |
| ---------------------- | ------ | -------- | ------------------------------------------------------------------ |
| `PAGEWELL_SECRET`      | secret | yes      | 32+ random bytes, e.g. `openssl rand -base64 32`; keep it the same |
| `TURNSTILE_SECRET_KEY` | secret | yes      | The secret key of your Cloudflare Turnstile widget                 |
| `PUBLIC_URL`           | var    | yes      | The site's https address, e.g. `https://example.com`               |
| `TURNSTILE_SITE_KEY`   | var    | yes      | The site key of the same Turnstile widget                          |

Until every required setting is there, or while a migration is pending, the site answers
"not set up yet" and the Worker's log says why (names only, never a value).

## Commands

| Command          | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `npm run build`  | Writes `public/` (static files and the admin app) and new migrations |
| `npm run dev`    | Build, apply migrations locally, `wrangler dev`                      |
| `npm run deploy` | Build, apply migrations to D1, `wrangler deploy`                     |

Rules for AI agents working in this folder: [AGENTS.md](AGENTS.md).
