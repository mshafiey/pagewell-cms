---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
---

`purgeFormEntries` takes `{ status }`: it then removes only entries that have had this inbox status for the given days, counted from the status change. Core keeps that time when the plugin's table has a `status_at TEXT` column (ADR 0065).
