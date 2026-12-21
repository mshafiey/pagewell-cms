---
"@pagewell/admin": minor
"@pagewell/knowledge": patch
"@pagewell/schemas": patch
---

Add the Photos screen to the admin: the media library with an upload for photos and PDFs. A photo uploaded there gets its smaller copies made in the browser (ADR 0040), and the list shows the 480 px copy. File names with characters the server refuses are cleaned first. The AI's intro says that owner uploads get the copies and its own do not.
The media rules a browser needs (`MEDIA_MIME_TYPES`, copy widths, `variantKey`) move to a Zod-free module of `@pagewell/schemas`, so the admin bundle stays small; the exports are unchanged.

