---
"@pagewell/core": minor
"@pagewell/schemas": minor
"@pagewell/server": minor
"@pagewell/admin": minor
"@pagewell/plugin-sdk": minor
"@pagewell/mcp": patch
"@pagewell/knowledge": patch
---

Plugin post fields can keep one value per translation (`postFields.add({ ..., perLocale: true })`): the admin form shows one part per translation, and a live page and its structured data get the page's language only, never another language's (ADR 0059). `listLivePostFields` now takes the page's locale.
