---
"@pagewell/cli": minor
"@pagewell/core": minor
"@pagewell/schemas": minor
"create-pagewell": patch
---

Add `pagewell import <export.json> [--media <folder>]`: fills a new, empty site from a weekly backup file (ADR 0082). The whole file is checked first, and with one problem nothing is written. Accounts and secrets are never imported; an author with an account of the same username or email keeps the work, everything else becomes the owner's. The media files are copied from a folder, and missing ones are listed. In core: `importSite`, `mediaFileKeys` and `checkMediaFile`.
