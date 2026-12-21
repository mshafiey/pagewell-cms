---
"@pagewell/schemas": minor
"@pagewell/render": minor
"@pagewell/core": minor
"@pagewell/mcp": minor
"@pagewell/knowledge": patch
---

Themes can ship their own fixed texts per language in `words.json` (ADR 0060): they join `{{words.*}}` in the page's language, a missing language falls back to Pagewell's word, and `get_theme` lists them for the AI.
