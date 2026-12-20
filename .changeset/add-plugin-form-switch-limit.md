---
"@pagewell/core": minor
"@pagewell/plugin-sdk": minor
---

Plugin visitor forms take `enabledBy` (a boolean plugin setting that opens the form; a 404 while it is false) and `perHour` (a lower hourly limit per sender, 1 to 5). The form handle gains `isOpen(settings)` so a page can hide a closed form (ADR 0043).
