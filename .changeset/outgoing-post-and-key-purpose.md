---
"@pagewell/core": minor
"@pagewell/adapter-node": minor
---

The `OutgoingFetch` port takes an optional `method` (`GET` or `POST`) and `body`; adapter-node sends them. Core's public-address check is shared (`safePublicUrl`), and each encrypted secret names the purpose of its key (TOTP secrets keep their key).
