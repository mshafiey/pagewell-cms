---
"@pagewell/cli": minor
"create-pagewell": minor
---

One repo can put several sites online: the workflow "go live" takes a `site`, which runs in the GitHub Environment of that name with its own Cloudflare token, and `cloudflare-setup --site <name>` names the Worker, database and bucket after it (ADR 0090).
