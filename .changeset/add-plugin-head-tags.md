---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/render": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
"@pagewell/plugin-analytics": minor
---

Add plugin page-head tags: `ctx.head.add({ scriptHosts, connectHosts, tags })` adds allow-listed tags (an https script file, a named meta, a preconnect link; `HeadTagSchema`) to the <head> of live pages while the plugin is on. Core checks every tag and its host on each page (`pluginHeadTags`), the renderer escapes every value, and the page CSP allows the installed plugins' declared hosts (`pluginHeadHosts`). `plugin-analytics` adds the Cloudflare Web Analytics script.
