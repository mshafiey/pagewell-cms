---
"@pagewell/core": patch
---

A full scheduled-publish run (20 posts and 20 pages, webhook set) now takes 22 queries instead of 134, under the 50-query budget. Its audit rows go in multi-row inserts, search rows are removed with one delete per type (also in the search index rebuild), and the site version listener skips `content:afterPublish` events with `by: "system"`, because the run already bumps the version once in its batch.
