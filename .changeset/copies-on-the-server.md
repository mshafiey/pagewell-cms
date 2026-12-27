---
"@pagewell/core": minor
"@pagewell/adapter-cloudflare": minor
"@pagewell/knowledge": patch
---

A photo gets its smaller copies on the server, whoever uploads it: the admin, an app's form or the AI (ADR 0107). A new optional port, `PictureSizes`, makes them; on Workers it uses the Images binding when the Wrangler config has `"images": { "binding": "IMAGES" }`. Without it the browser makes the copies as before.
