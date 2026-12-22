---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
---

A plugin can bring its own script files for live pages: `ctx.head.add({ scripts: { ask: "<code>" }, … })`, loaded by a script tag with `src: pluginScriptPath(<plugin id>, "ask")`. The site serves them itself, so the page CSP does not change (ADR 0081).
