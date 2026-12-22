---
"@pagewell/assets": minor
"@pagewell/cli": minor
"@pagewell/core": minor
"@pagewell/render": minor
"@pagewell/server": minor
---

A local site is easier to try. Without `PAGEWELL_SECRET`, the CLI keeps its made-up secret in the data folder (`local-secret.key`), so the owner's password still works after a restart. Without a bot check key, the visitor forms of a local site send. Production needs both, as before.
