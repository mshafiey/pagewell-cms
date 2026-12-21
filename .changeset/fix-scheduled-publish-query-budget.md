---
"@pagewell/core": patch
---

A full scheduled-publish run (20 posts and 20 pages, webhook set) now takes 22 queries instead of 134, under the 50-query budget. Its audit rows go in multi-row inserts, search rows are removed with one delete per type (also in the search index rebuild), and `content:afterPublish` gets an optional `batched: true` flag: the scheduled run sets it, because it already bumps the site version once in its batch, so the version listener does not bump again per item. The core gzip size budget goes from 430560 to 430934 bytes (measured 430684 + 250) for this code.
