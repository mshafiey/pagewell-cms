---
"@pagewell/samples": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
"@pagewell/cli": minor
---

Move the sandbox's sample sites out of core into the new package `@pagewell/samples` (ADR 0071). Sites change nothing: the server passes the samples in.
If you call core yourself, `startSandbox`, `switchSandbox` and `sampleStarter` now take `{ sites: SAMPLES, files }` instead of `files`, with `SAMPLES` from `@pagewell/samples`. `@pagewell/core/sandbox` no longer exports `SAMPLES`, `SAMPLE_BUSINESS` (now `SAMPLES[preset].business`) and `doc`. `checkSampleSlugs` is the start check that no plugin sample repeats a slug of a sample site.
