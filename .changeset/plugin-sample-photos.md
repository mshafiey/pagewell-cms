---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
"@pagewell/assets": patch
---

Plugins can bring sample photos (ADR 0066): `ctx.samples.photos([...])` names them, `samplePhotoRef(n)` stands for the media id in sample items, page blocks and post covers, and the site ships the files under `assets/samples/<plugin id>/`. The sample site now starts without pictures when their files are not installed.
`sampleItemRows` takes `mediaIds`, and `PluginSamples` has `photos`.
