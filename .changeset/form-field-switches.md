---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
---

Plugin visitor forms take `fieldsEnabledBy` (`{ email: "askEmail" }`): while that boolean plugin setting is false, an entry with the field is refused and nothing is stored (ADR 0089).
