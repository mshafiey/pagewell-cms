---
"@pagewell/core": minor
"@pagewell/plugin-sdk": patch
---

A plugin migration with two statements and no `--> statement-breakpoint` between them fails the start. Before,
Node ran only the first statement and said nothing. A comment at the end of a statement no longer breaks the
migration file that `pagewell build` writes.
