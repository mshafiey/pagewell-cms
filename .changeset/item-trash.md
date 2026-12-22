---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
"@pagewell/knowledge": patch
---

Items of plugin content types have a trash (ADR 0077): `trashItem`, `restoreItem`, `deleteItemForever` and
`listTrashedItems`, and routes on every schema screen. People only, and only for an item that is not live. The
weekly job deletes what sat there for 30 days. New migration `0007_item_trash`.
A plugin route of its own at one of the new screen addresses (`…/trash`, `…/items/:id/trash`,
`…/items/:id/restore`, `DELETE …/items/:id`) is refused at start.
Taking an item off the site is a conflict when somebody changed it at the same moment.
