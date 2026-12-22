---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
---

Plugin samples can point at each other (ADR 0064): give a sample item `ref: sampleItemRef(n)` and use the same ref where another sample item or a sample page's block holds an item id. A sample item of every language (`itemLocale: "main"`) now loads once, so lists and site search show it once.
`sampleItemRows` returns `{ rows, ids }` and takes `defaultLocale`.
