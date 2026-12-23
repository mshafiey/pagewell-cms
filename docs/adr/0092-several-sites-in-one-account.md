# 0092 Several sites in one Cloudflare account, each with its own domain

- Status: proposed
- Date: 2026-12-23

## Context

ADR 0090 gives every site of a repo a Cloudflare account of its own. One owner often has several sites and domains in one
account. Their parts have different names already, but the sites shared their rate-limit counters, had only a `workers.dev`
address, and each needed its own copy of the same token. In a workflow Wrangler asks nothing: it takes a domain
from another Worker and replaces a DNS record.

## Options

1. The owner connects the domain in the dashboard, and sets `PUBLIC_URL` and the bot check by hand.
2. A list of sites and domains in the repo: names of sites are then in git.
3. The domain as a variable of the site on GitHub; "go live" checks it and Wrangler connects it.

## Decision

Option 3.

- **The domain** is the variable `PAGEWELL_SITE_DOMAIN` of the site's Environment, set by `site add --domain` or
  `site domain`. A repo with one site sets `PAGEWELL_DOMAIN` for the repo; a named site never inherits it. The site then answers there and no longer on `workers.dev`.
- **Before anything is made,** `cloudflare-setup` stops unless the domain is active in the account and free: no other
  Worker has it, no route catches it, and it has no A, AAAA or CNAME record. It never removes one.
- **The bot check** gets the new address added. That is the only thing the setup changes.
- **The rate limits** of a site have numbers made from its name.
- **The region** of a new database and bucket is the variable `PAGEWELL_REGION`, set by `site add` from the time zone of the
  owner's computer or `--region`. Without it Cloudflare makes them near the machine of the workflow, often in another part of the
  world than the owner. A part that is there never moves.
- **The token:** when the repo has the secret `CLOUDFLARE_API_TOKEN`, `site add` asks for none and all sites use it. A site
  with its own token in its Environment uses that. GitHub gives a job the repo's secret when the Environment has none.

## Consequences

- One account can hold sites of several repos: `SITE_REPO` still keeps a repo from taking a Worker of another one.
- A shared token opens every site and domain of the account. A customer's site should have its own account and token.
- With a domain the token needs three more rights: Zone Read, DNS Read and Workers Routes Edit.
- The free plan allows 5 cron triggers for an account and every site uses one.
- Two sites that ask for the same free domain in the same minute can both pass the check, and the last one gets it.
  Cloudflare has no claim that refuses. A domain in use is never taken this way.
- `www` is a name of its own: a redirect rule in Cloudflare sends it to the domain.
