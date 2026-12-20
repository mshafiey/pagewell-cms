---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
---

Add plugin themes: `ctx.themes.add({ name, theme })` ships a whole theme, checked at start like any theme (logical CSS properties only). Core serves `POST /api/admin/plugins/<id>/themes/<name>` (plugin on, `pages:edit`), which puts it in the site preview as one step; a person makes it live with Apply.
