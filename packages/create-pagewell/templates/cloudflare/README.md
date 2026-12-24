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

## Go live from GitHub

This needs no terminal, so it works from a phone. Only the owner of the repo can do it, and the repo must be private,
on a personal GitHub account, with `package-lock.json` and `migrations/` in it. A run that GitHub shows as skipped was not
started by the owner, not on `main`, or the repo is not private.

The `name` in `wrangler.jsonc` must be new in your Cloudflare account: the site would take an old database, bucket or KV
namespace of the same name.

1. Open **R2** and **Workers & Pages** once in the Cloudflare dashboard. R2 asks for a payment card, also on the free
   plan.
2. In Cloudflare, open **My Profile → API Tokens → Create Token → Custom token**. Add these rights, all of the kind
   **Account**, for the one account of this site:

   | Right              | Level |
   | ------------------ | ----- |
   | Account Settings   | Read  |
   | Workers Scripts    | Edit  |
   | D1                 | Edit  |
   | Workers KV Storage | Edit  |
   | Workers R2 Storage | Edit  |
   | Turnstile          | Edit  |

   For an own domain, which must be in the same account, add three rights of the kind **Zone** for it: Zone Read, DNS
   Read and Workers Routes Edit.

3. In the repo on GitHub, open **Settings → Secrets and variables → Actions → New repository secret**. Name it
   `CLOUDFLARE_API_TOKEN` and paste the token there. Never paste it in a file or a chat.
4. Open **Actions → go live → Run workflow** with `deploy`. It makes the database, the bucket, the KV namespace and the
   bot check, and shows the address of the site on `workers.dev`.
5. Run it once more with `first login`. Open the link in the log within 30 minutes and make your account.
   Add no other people to the repo before that: whoever reads the log can use the link.

Run `deploy` again after every change on `main`. The workflow fills in `wrangler.jsonc` for each run, so leave its empty
ids as they are. Whoever can push to this repo can use the token: keep that to yourself.

## Your own domain

In the repo on GitHub, open **Settings → Secrets and variables → Actions → Variables**, add `PAGEWELL_DOMAIN` with your
domain, like `example.com`, and run `deploy` again. The workflow stops when another website uses that domain.

## Several sites from this repo

The same code can run several sites, in one Cloudflare account or each in its own. This needs a terminal, the
[GitHub command `gh`](https://cli.github.com) signed in as the owner of the repo, and GitHub Pro or Team. For
sites in one account, do steps 1 to 3 above once. For sites with their own accounts, skip step 3 and do steps 1 and 2 in
each account. Then run for each site:

```sh
npx pagewell site add <name> --domain <domain>
```

Without `--domain` it gets a free address. The command asks for the token if the repo has none, checks the account, puts the site online and shows the link for its owner account.

| Command                                    | What it does                                                  |
| ------------------------------------------ | ------------------------------------------------------------- |
| `npx pagewell site domain <name> <domain>` | Gives a site its own domain                                   |
| `npx pagewell site list`                   | The sites of this repo                                        |
| `npx pagewell site deploy <name>`          | Puts `main` online for one site; `--all`: for all, one by one |
| `npx pagewell site login <name>`           | A new link for the owner account, while the site has none     |

## Deploy from your computer

Choose this or the workflow, not both: the workflow refuses a site that was deployed by hand.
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

| Name                   | Kind   | Required | What it is                                                                                            |
| ---------------------- | ------ | -------- | ----------------------------------------------------------------------------------------------------- |
| `PAGEWELL_SECRET`      | secret | yes      | 32+ random bytes, e.g. `openssl rand -base64 32`; keep it the same                                    |
| `TURNSTILE_SECRET_KEY` | secret | yes      | The secret key of your Cloudflare Turnstile widget                                                    |
| `PUBLIC_URL`           | var    | yes      | The site's https address, e.g. `https://example.com`                                                  |
| `TURNSTILE_SITE_KEY`   | var    | yes      | The site key of the same Turnstile widget                                                             |
| `BREVO_API_KEY`        | secret | no       | Sends sign-in and reset links with [Brevo](https://www.brevo.com)                                     |
| `RESEND_API_KEY`       | secret | no       | Sends them with [Resend](https://resend.com) instead                                                  |
| `EMAIL_FROM`           | secret | no       | The sender, e.g. `My site <no-reply@example.com>`; your provider must know this address or its domain |
| `EMAIL_PROVIDER`       | secret | no       | `resend`: use Resend although a Brevo key is there                                                    |
| `OWNER_EMAIL`          | secret | no       | The first owner's address: `/admin/setup` can then email the setup link                               |
| `SHARED_EMAIL`         | secret | no       | `1`: the sender is shared between sites, so the owner sees a reminder to get an own one               |

Without an email key and `EMAIL_FROM`, the sign-in screen offers no email links; passwords, recovery codes and
`reset-owner` work the same. Set these with `npx wrangler secret put <NAME>`, so a deploy keeps them.

Until every required setting is there, or while a migration is pending, the site answers
"not set up yet" and the Worker's log says why (names only, never a value).

## Commands

| Command          | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `npm run build`  | Writes `public/` (static files and the admin app) and new migrations |
| `npm run dev`    | Build, apply migrations locally, `wrangler dev`                      |
| `npm run deploy` | Build, apply migrations to D1, `wrangler deploy`                     |

Rules for AI agents working in this folder: [AGENTS.md](AGENTS.md).
