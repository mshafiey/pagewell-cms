---
"@pagewell/cli": minor
"create-pagewell": minor
---

Several sites can share one Cloudflare account: a site can have its own domain (`site add --domain`, `site domain`, or the variable `PAGEWELL_DOMAIN` for a repo with one site), its own rate-limit counters, and use one token of the repo. A domain that another site uses is never taken (ADR 0092).
