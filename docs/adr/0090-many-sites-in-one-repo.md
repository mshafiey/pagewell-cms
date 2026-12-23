# 0090 One repo, many sites on Cloudflare

- Status: proposed
- Date: 2026-12-23

## Context

"Go live" (ADR 0084) puts one site per repo online: one token in the repo, one name in `wrangler.jsonc`. Some people run
the same code for several sites, each in a Cloudflare account of its own. A repo per site would copy the code each time.

## Options

1. A repo per site: every change is made once per repo.
2. A folder with a config per site in the repo: the names of the sites and their live ids are in git.
3. A GitHub Environment per site: it holds the token of that site only, and nothing about a site is in git.

## Decision

Option 3.

- "Go live" takes an optional `site`. The job then runs in the GitHub Environment of that name, which has the secret
  `CLOUDFLARE_API_TOKEN` and the variable `PAGEWELL_SITE` with the same name. Without `site` all stays as in ADR 0084.
- GitHub makes an empty Environment for any new name, also one with a typo. So the job stops unless `PAGEWELL_SITE` is the
  name. The variable is set last, after the token.
- `cloudflare-setup --site <name>` gives the Worker, the database, the bucket, the key-value store and the bot check that
  name, in the checkout only. It has 1 to 40 lowercase letters, digits and `-`.
- `SITE_REPO` stays the repo: a site never takes a Worker of another repo.

## Consequences

- A new site needs no commit. All sites of a repo run the same code of `main`; each deploys on its own.
- Environments in a private repo need GitHub Pro, Team or Enterprise.
- Two sites in the same Cloudflare account share their rate-limit counters (`namespace_id`). Give each its own account.
- The token must not also be a secret of the repo: a site whose Environment has none would use it.
- ADR 0091 has the commands that make and list sites.
