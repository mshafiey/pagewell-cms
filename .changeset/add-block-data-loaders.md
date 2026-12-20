---
"@pagewell/core": minor
"@pagewell/render": minor
"@pagewell/schemas": minor
"@pagewell/mcp": minor
"@pagewell/plugin-sdk": minor
---

Plugin blocks can declare a block-data loader (`load: { adds, run }`): it reads published posts and items when the page is drawn, within a shared budget of 6 reads a page, and the AI's design tools say which fields it fills in (ADR 0046).
