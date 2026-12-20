---
"@pagewell/admin": minor
"@pagewell/adapter-node": minor
---

Add `@pagewell/admin`, the prebuilt Angular admin app (static files in `dist/`): app shell and the sign-in screens (password with the authenticator code, the one-time setup link with recovery codes shown once, and a new password with a recovery code). `@pagewell/adapter-node` now serves it at `/admin` from the installed package (`adminDir` option), with a strict CSP for the page and a long cache for the hashed files.
