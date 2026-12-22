---
"@pagewell/admin": patch
"@pagewell/core": minor
"@pagewell/server": minor
---

Saving the fields an app adds to a post can name the version the person has open (`?baseRevision=` in the admin API): when somebody changed the post since, it is a conflict and nothing is replaced. The "Fields from apps" screen sends it. `savePostPluginFields` and the admin API now answer `{ data, updatedAt }`.
