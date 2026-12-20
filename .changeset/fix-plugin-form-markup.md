---
"@pagewell/schemas": minor
"@pagewell/core": patch
---

Add `plainText(max)` and `hasMarkup` to the schemas. A plugin visitor form now refuses any field that holds HTML markup before storing it, even when the plugin's own schema forgets to.
