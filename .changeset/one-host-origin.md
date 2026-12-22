---
"@pagewell/server": patch
---

A site on one host (no `siteOrigin`) now uses that host as the public address: webhook messages carry their links, and the AI gets the site and feed addresses. Before, both were empty. `siteOrigin` set only under `public` now counts for the AI's links too, and `admin.siteOrigin` no longer takes null.
