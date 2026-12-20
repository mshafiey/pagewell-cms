---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/mcp": minor
"@pagewell/plugin-sdk": minor
"@pagewell/admin": minor
---

Plugins can add typed fields to core posts (`ctx.postFields.add`): stored per post and plugin (migration `0004_post_plugin_fields`), checked by the plugin's schema, saved by people through `PUT /api/admin/posts/<id>/plugin-fields/<plugin>`, drawn in the admin at `/posts/<id>/fields`, and shown to the AI in `get_post` as `pluginFields`.
