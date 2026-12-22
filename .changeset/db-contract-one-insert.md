---
"@pagewell/core": patch
---

The `Db` contract check for long id lists adds its rows with one statement, so it is quick on a slow driver.
