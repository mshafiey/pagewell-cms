---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
"@pagewell/server": minor
---

Add plugin sandbox samples: `ctx.samples.add(type, items)` ships example items of a plugin content type in every locale. The sandbox loads the samples of the plugins that are on, published, with the sample site (`pluginSamples`, a new optional argument of `startSandbox` and `switchSandbox`) and removes them on stop; a site with plugin items no longer counts as empty.
