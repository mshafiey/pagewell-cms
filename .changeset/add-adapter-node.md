---
"@pagewell/adapter-node": minor
"@pagewell/core": minor
---

Add `@pagewell/adapter-node`: `startNode(config, options)` runs a site on Node with `node:sqlite` (WAL), media on disk, `Kv` in SQLite, a size-capped page cache, timer jobs and one HTTP port through `@hono/node-server`, the caller's address from the socket or a trusted proxy header, and `/admin`, `/ui.js`, `/forms.js` and `/fonts/*` served from the assets folder. Core gets the `OutgoingFetch` port (`platform.fetch`, never follows redirects) and `isStorageKey`; on Node the photo fetch connects only to public addresses after DNS resolution, on every redirect hop.
