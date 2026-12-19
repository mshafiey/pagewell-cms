---
"@pagewell/core": minor
---

Add the AI's "pages" guide (`PAGES_GUIDE`, built from the block list with an example per block) and `pageOutline`, `siteTextsOf` in `@pagewell/core/public`, and the sandbox: an owner tries the personal or company sample site on an empty site and turns it off again (`getSandbox`, `startSandbox`, `switchSandbox`, `stopSandbox`, `sampleStarter` for the first setup). Samples are written in list form and published as `@pagewell/core/sandbox`; `assertNoSandbox` is the content guard that refuses every content create while the sandbox is on.
