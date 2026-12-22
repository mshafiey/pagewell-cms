---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
"@pagewell/knowledge": patch
---

Items of plugin content types keep their older versions (ADR 0079): each save that changes one keeps the draft before it, the last 20.
`listItemRevisions` and `restoreItemRevision`, and routes on every schema screen, let a person make one the draft
again; the live copy stays. No new migration.
A plugin route of its own at `…/items/:id/revisions` or `…/items/:id/revisions/:revisionId/restore` of a screen is
refused at start.
