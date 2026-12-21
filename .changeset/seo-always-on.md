---
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
---

Plugin item pages are in the sitemap by default (`sitemap: { off: "<reason>" }` to leave them out; `false` fails the start), and `checkSeo` in `@pagewell/plugin-sdk/testing` checks each page type's samples for a title, a description and valid structured data.
