---
"@pagewell/server": minor
"@pagewell/core": minor
"@pagewell/adapter-node": minor
---

Mount plugins: `createServer({ plugins })` serves each plugin's admin routes at
`/api/admin/plugins/<id>` (after the session and origin checks), its visitor reads at
`/api/public/plugins/<id>`, the Apps list at `GET /api/admin/plugins`, and adds the plugins' MCP
tools, guides and hooks. `startNode` applies the plugins' own migrations at start.
