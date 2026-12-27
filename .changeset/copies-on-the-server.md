---
"@pagewell/core": minor
"@pagewell/schemas": minor
"@pagewell/render": minor
"@pagewell/server": minor
"@pagewell/admin": minor
"@pagewell/adapter-cloudflare": minor
"@pagewell/mcp": patch
"@pagewell/knowledge": patch
"@pagewell/plugin-sdk": patch
---

Photos in fixed sizes, made on the server (ADR 0107).

- A photo gets its smaller copies whoever uploads it: the admin, an app's form or the AI. A new optional port, `PictureSizes`, makes them; on Workers it uses the Images binding when the Wrangler config has `"images": { "binding": "IMAGES" }`. Without it the browser makes the copies as before.
- A fourth width, 240 px, for long lists.
- The admin keeps the photo as it was sent. Only a file over 5 MB is fitted in the browser.
- A theme says how wide it shows a photo: `pw.pictureHalf`, `pw.pictureCard` and `pw.pictureSmall` beside `pw.picture`. A page shares its 1600 px copy.
- A job gives the photos already stored their missing copies, a few per run.
- The quota counts the real bytes of the copies (migration `0008_media_variant_bytes`).
