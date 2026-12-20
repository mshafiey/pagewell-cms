---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/admin": minor
---

Add guest preview links (ADR 0041): a person with edit rights shares one draft post or page through a secret link that ends after 1 to 30 days, can be revoked, and stops when the draft is scheduled, published or deleted. Only the SHA-256 of the secret is stored. Core adds `createPreviewLink`, `listPreviewLinks`, `revokePreviewLink`, `openPreviewLink` and the `preview_links` table (migration `0003_preview_links`); the server serves `GET /preview/draft/<token>` (no-index, no-store, no-referrer) and `/api/admin/preview-links`; the admin page editor gets "Share preview link". The AI has no tool for it.
