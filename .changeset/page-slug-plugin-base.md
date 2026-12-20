---
"@pagewell/core": minor
"@pagewell/mcp": minor
"@pagewell/knowledge": patch
---

A page or post slug that equals a plugin content type's page base (ADR 0042) is refused on save, with a message that names the app's pages. A clash an item already had is kept, and the AI's page and post tools warn about it. `get_site_info` (summary) lists the apps' addresses (`appAddresses`); core exports `pluginPageBases`, `pluginPageOf` and `pluginBaseMessage`.
