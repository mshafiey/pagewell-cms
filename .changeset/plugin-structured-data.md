---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/render": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
"@pagewell/knowledge": patch
---

Plugins can add schema.org structured data to live pages: `page.structuredData` for their item pages and `ctx.structuredData.posts` for core posts. Core checks the node (`StructuredDataSchema`), puts it on the page's `Article` node with core's facts kept, and writes the JSON-LD block with `<`, `>`, `&`, U+2028 and U+2029 escaped.
