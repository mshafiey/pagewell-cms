---
"@pagewell/core": minor
---

Add the first core modules: settings (cached read, people-only update with the operator's plugin list from `CoreConfig.allowedPlugins`), the audit log (record, list, yearly purge), the shared slug check for pages and posts, and the trash (delete for good, empty, 30-day purge). Add `Deps` with `createDeps(platform, requestId)`, `isPluginOn`/`mayHavePlugin`, and `createTestDeps()` plus a query counter (`createTestDb({ onQuery })`) in `@pagewell/core/testing`.
