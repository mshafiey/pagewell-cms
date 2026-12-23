---
"@pagewell/cli": minor
"create-pagewell": patch
---

`pagewell setup-link` and `pagewell reset-owner` also work for a site on Cloudflare: `--remote` prints a one-time link for the live site, `--local` one for the copy of `wrangler dev`. Only the hash of the link's token goes to the database, through the project's Wrangler, and `PAGEWELL_SECRET` is not needed (ADR 0035).
