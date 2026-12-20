---
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
---

Add plugin jobs: `ctx.jobs.add({ name, every: "run" | "week", run(deps) })`. `runJobs` calls them after the core jobs of the same tier, only while the plugin is on, without the server secret; a failing weekly plugin job never makes the core weekly batch retry. `testPlugin(...).job(name)` runs one in a test.
