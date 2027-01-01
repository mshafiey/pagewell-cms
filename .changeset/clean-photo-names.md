---
"@pagewell/schemas": minor
"@pagewell/mcp": patch
"@pagewell/admin": patch
---

`upload_media_to_draft` takes a photo whose file name has characters such as `+`, `,` or `%`: each becomes `-`, as in the admin. `cleanFilename` moves from the admin to `@pagewell/schemas`.
