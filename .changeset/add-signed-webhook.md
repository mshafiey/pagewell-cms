---
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/schemas": minor
"@pagewell/mcp": minor
"@pagewell/cli": patch
---

Add a signed webhook for live changes (ADR 0063): an owner sets one https address at `/api/admin/webhook`; every publish, update and unpublish of a post, page or plugin item is queued and sent by the jobs runner as an HMAC-SHA256-signed POST with bounded retries. The AI sees only whether a webhook is set and its host.
