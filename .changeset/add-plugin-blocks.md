---
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
---

Add plugin page blocks: `ctx.blocks.add({ name, label, fields, template, css })` adds a section kind `<plugin id>-<name>`. Pages check its data with the plugin's schema; the live site and the preview draw it with the plugin's template and CSS (checked at start, logical properties only) unless the theme has its own `section-<kind>.html`, and only while the plugin is on.
