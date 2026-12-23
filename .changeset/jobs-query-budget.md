---
"@pagewell/core": minor
"@pagewell/server": patch
---

Keep every jobs run under 50 database queries: the weekly jobs run one per quiet run (ADR 0085). `runWeeklyBackup` no longer purges media and audit rows (they are weekly jobs of their own) and returns `{ key }` only.
