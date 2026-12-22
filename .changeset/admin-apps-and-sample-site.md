---
"@pagewell/admin": minor
"@pagewell/core": minor
"@pagewell/schemas": minor
"@pagewell/server": minor
"@pagewell/knowledge": patch
---

The admin has an Apps screen, where owners and admins turn an installed plugin on or off, and the owner starts, changes or stops the sample site on Home. Both say what goes away before they do it, and the AI knows where the screens are. `PUT /api/admin/plugins/{id}` (`setPluginOn` in core) changes one plugin only, and a settings save keeps the stored state of a plugin the operator does not allow.
