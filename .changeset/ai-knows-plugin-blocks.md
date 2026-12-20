---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
"@pagewell/schemas": minor
"@pagewell/mcp": minor
---

The AI's design tools know plugin blocks and themes (ADR 0044). **Breaking for plugin authors:** `ctx.blocks.add` now needs `description` (one line, at most 200 characters) and `sample` (one `data` object the block's own `fields` accept; a refused sample is a start error). `ctx.themes.add` takes an optional one-line `description`. The `get_guide` "pages" guide lists the blocks of plugins that are on after the core blocks; `get_theme` adds `plugins` (their blocks and themes) and a note for every plugin block the theme does not draw itself.
