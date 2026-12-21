---
"@pagewell/core": patch
---

Saving a post's plugin fields re-checks the post's status inside the write: a post published, scheduled or trashed meanwhile is a conflict and nothing is written.
