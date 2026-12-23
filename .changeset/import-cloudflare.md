---
"@pagewell/cli": minor
"@pagewell/core": minor
"create-pagewell": patch
---

`pagewell import` also fills an empty site on Cloudflare, from the owner's computer: `--remote` writes the live D1 database and R2 bucket through the project's Wrangler, `--local` the copy of `wrangler dev`, and without either it only checks the file. The checks are the ones of the Node import, the content goes over as one file, and the texts and settings of a site with content are never changed (ADR 0082). In core: `IMPORT_TABLES`, `SITE_IS_EMPTY` and `SEARCH_STATE_KEYS`.
