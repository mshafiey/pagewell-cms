---
"@pagewell/core": minor
"@pagewell/render": patch
---

`@pagewell/core/public` reads what the page renderer needs from published rows: `buildSiteView` (brand, menus with live links, categories, photos, site texts; a preview can hand in its own rows), `livePageData` (a page's lists with photos and links, and the newest posts its sections ask for), `buildSiteData` (the whole site in one language for the AI and the admin), and exports `liveBrand`. `@pagewell/render` exports the `SiteLink` type.
