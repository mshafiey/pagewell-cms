---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
"@pagewell/knowledge": patch
---

A content type of a plugin can have its own rules, on every way in (ADR 0080). `checkPublish` refuses a publish with
reasons the person reads. `serverFields` names fields only the plugin's code writes, with the new last argument of
`saveItemDraft`; `serverFieldsOnSave` says which of them a new draft keeps.
