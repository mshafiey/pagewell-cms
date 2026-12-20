---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
---

Add plugin visitor forms: `ctx.forms.public({ name, fields, table, maxBytes })` serves `POST /api/public/plugins/<id>/forms/<name>` with the core form guards (body cap, Origin, captcha, trap field, hourly limit per hashed sender) and stores each entry in the plugin's own `<prefix>_*` table. `listFormEntries` reads them back and `purgeFormEntries` removes old ones (for a weekly plugin job); `testPlugin(...).send(form, body)` sends one in a test.
