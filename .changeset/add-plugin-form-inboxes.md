---
"@pagewell/core": minor
"@pagewell/schemas": minor
"@pagewell/plugin-sdk": minor
"@pagewell/server": minor
"@pagewell/admin": minor
---

Plugin visitor forms can have an inbox (`inbox` on `forms.public`): a status per entry, core routes to list entries, change their status and make a post draft from one, and an admin screen at `/apps/<id>/inbox/<form>`. People with the inbox's permission only; never the AI (ADR 0050).
