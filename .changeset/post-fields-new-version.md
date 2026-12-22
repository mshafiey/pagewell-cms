---
"@pagewell/core": minor
---

Saving a post's plugin fields gives the post a new `updatedAt`, so Approvals notices the change and an approval of the version before is refused. A post changed while the fields are saved is a conflict.
