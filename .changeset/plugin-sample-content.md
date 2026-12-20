---
"@pagewell/core": minor
"@pagewell/server": patch
"@pagewell/plugin-sdk": minor
---

Plugins can ship core pages and posts for the sandbox: `ctx.samples.pages` (core and plugin blocks, an optional `home` and main-menu link) and `ctx.samples.posts`, in every locale, checked at start (ADR 0050). Breaking for direct callers: `pluginSamples` returns `{ items, pages, posts }`, and `startSandbox`/`switchSandbox` take that object.
