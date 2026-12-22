---
"@pagewell/admin": minor
"@pagewell/core": minor
"@pagewell/plugin-sdk": patch
"@pagewell/schemas": minor
---

`publishItem` and `saveItemDraft` take the version of the item the caller read (`baseRevision`): when somebody saved it since, the call is a conflict and nothing goes live or is overwritten. The admin's app screens send it.
