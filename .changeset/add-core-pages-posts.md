---
"@pagewell/core": minor
---

Add the posts and pages modules: create, list, count, edit, workflow (draft, review, scheduled, published), home page, trash and restore, and revisions (the last 20 versions, kept in the same guarded batch as each save). The AI edits drafts only, keeps the languages it did not send and is refused on live content. Page blocks are checked by the new `parseBlocks` block registry. Adds the `content:beforeSave`, `content:afterChange` and `content:afterPublish` hook events.
