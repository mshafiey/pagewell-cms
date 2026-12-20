---
"@pagewell/core": minor
"@pagewell/render": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
---

Add public pages for plugin content types: `page` in `contentTypes.register` serves `/<locale>/<base>/<slug>/` for each published item (and a paged list at `/<locale>/<base>/`) while the plugin is on, drawn by the site's theme with the plugin's template, SEO and Open Graph tags, the page cache, and opt-in sitemap and search entries. The item reader adds `list`, `count` and `byIds`; `searchContent` takes `itemTypes`.
