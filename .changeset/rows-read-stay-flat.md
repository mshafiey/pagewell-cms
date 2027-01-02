---
"@pagewell/core": patch
"@pagewell/server": patch
"@pagewell/adapter-cloudflare": patch
---

Pages, lists and saves read the same number of database rows however many posts a site has. While the database refuses reads, for example after a daily limit, visitors see the last known copy of a page instead of an error. Apply the new migration (`0010_search_rows`) before the deploy.
