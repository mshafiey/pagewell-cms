---
"@pagewell/core": minor
---

Saving a post's plugin fields gives the post a new `updatedAt`, so Approvals notices the change and an approval of the version before is refused. An AI change that waits for the post becomes old: it can only be sent back, so the AI proposes it again. A post changed while the fields are saved is a conflict.
