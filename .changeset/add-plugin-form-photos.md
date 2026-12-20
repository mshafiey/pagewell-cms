---
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
---

Plugin visitor forms can take photos (`photos` on `forms.public`): multipart bodies, JPEG/PNG/WebP checked by their bytes, hidden data removed, stored privately under the plugin's own storage prefix, shown to people with the form's permission and removed with their entries (ADR 0051).
