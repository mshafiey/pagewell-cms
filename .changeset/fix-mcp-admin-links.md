---
"@pagewell/mcp": patch
"@pagewell/admin": patch
---

Fix the admin links the AI gives the owner: they left out `/admin`, so each one opened a "not found" page of the public site. Links to uploaded photos now open the Photos screen, and the link to one waiting item opens the Approvals list. `McpRequest.adminUrl` is gone: the address follows from `adminOrigin`.
