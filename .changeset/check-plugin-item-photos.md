---
"@pagewell/core": minor
"@pagewell/schemas": minor
"@pagewell/server": minor
---

Photos of plugin items are protected like photos of posts. An AI draft may only name photos of the library, the uses
of a photo name the items that show it, and the AI cannot change the alt text of a photo on a live item. The unused
`GET media/:id/usage` is gone: `GET media/uses?ids=` answers the same question.
