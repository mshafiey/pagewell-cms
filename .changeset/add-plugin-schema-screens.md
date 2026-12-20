---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
"@pagewell/admin": minor
---

Add plugin schema screens: `ctx.screens.add({ name, label, type, fields })` gives a plugin content type a list and an edit form in the admin panel with no plugin admin code. `screenFields(zodObject)` makes the fields from the type's Zod schema; core serves the list, read, save, publish and unpublish routes with the type's permissions, and the Apps list carries each plugin's `screens`.
