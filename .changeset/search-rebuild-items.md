---
"@pagewell/core": minor
"@pagewell/server": patch
---

The search rebuild job also builds the rows of live plugin items (published copy only, drafts never) of every content type whose page has `search`. `rebuildSearchIndex(deps, types)` takes the content types; `runJobs` passes every registered one. A type that gains `search` gets its live items indexed by the next runs. Sandbox sample items are found by site search at once.
