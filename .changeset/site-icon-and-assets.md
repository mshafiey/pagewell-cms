---
"@pagewell/assets": minor
"@pagewell/adapter-node": minor
"@pagewell/cli": minor
"@pagewell/server": minor
---

Every site has an icon: `@pagewell/assets` ships a neutral `favicon.svg`, and a project replaces it with `assets/favicon.svg`. `pagewell dev` now puts the project's `assets/` folder over the shipped files, like `pagewell build` does (ADR 0076).
