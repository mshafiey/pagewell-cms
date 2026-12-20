---
"@pagewell/core": minor
---

Add `DB_CONTRACT` to `@pagewell/core/testing`: the checks every `Db` driver must pass (batch order and rollback, guards, `json_each`, joins, relational queries, FTS5 search). Core runs them on Node SQLite in memory, `@pagewell/adapter-node` on a SQLite file.
