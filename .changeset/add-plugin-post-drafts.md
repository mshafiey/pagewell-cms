---
"@pagewell/core": minor
"@pagewell/schemas": minor
"@pagewell/plugin-sdk": minor
---

Plugins can make core post drafts from their own data with `createPostDraft` (plain `bodyText` or rich text, a slug from the title, drafts only). `createPost` now takes `SecretFreeDeps`, and `testPlugin` adds its test person to the users table (ADR 0048).
