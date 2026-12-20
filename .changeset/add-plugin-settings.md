---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
"@pagewell/plugin-analytics": minor
"@pagewell/admin": minor
---

Add plugin settings: a plugin's `settings` schema (every field with a default) gets core `GET` and `PUT /api/admin/plugins/<id>/settings` for people with `settings:manage`, checked by the schema, audited, and a 404 while the plugin is off. `readPluginSettings(deps, id, schema)` and a public route's `settings(schema)` read them typed. `settingsFields` draws a form at `/apps/<id>/settings` in the admin panel. The general settings answer no longer includes `pluginSettings`, and the AI has no settings tool. `plugin-analytics` uses the core routes; its schema defaults to `provider: "none"`.
