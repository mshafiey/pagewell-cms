---
"@pagewell/core": minor
"@pagewell/mcp": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
---

Harden plugins: plugin handlers and hooks get `PluginDeps` (no `authSecret`); the migration scan
strips comments and strings, allows only schema changes and writes on `<prefix>_` objects, and runs
again in `migratePlugins`; an off plugin's MCP tools and guides are hidden per request (`hidden` in
`McpRequest`); plugin admin writes are audited; plugin routes match the raw path only; plugin hooks
also run on upload, preview and job buses.
