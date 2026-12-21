---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
"@pagewell/render": minor
"@pagewell/schemas": minor
"@pagewell/mcp": patch
---

Plugins can add words in every language (`ctx.words.add`); themes read them as `appWords.<plugin>.<key>` in the page's language (ADR 0059).
