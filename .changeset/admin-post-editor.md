---
"@pagewell/admin": minor
"@pagewell/core": patch
"@pagewell/schemas": minor
"@pagewell/server": minor
---

Add the Posts screens to the admin (ADR 0067): a list of every post, and a visual editor for a post's words in each site language, with save, send for approval, publish and take offline. `PUT posts/:id` takes an optional `baseRevision`, so a save never overwrites a version the person did not open.
