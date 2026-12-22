---
"@pagewell/admin": patch
"@pagewell/core": minor
"@pagewell/plugin-sdk": patch
"@pagewell/schemas": patch
"@pagewell/server": patch
---

A form inbox shows every entry, not only the newest 100: the screen loads one status at a time with
"Show more". `GET …/inbox/<form>/entries` takes `status`, `limit` (default 20, at most 50) and `cursor`, and
answers `nextCursor`. `testPlugin().admin` takes a `query`.
