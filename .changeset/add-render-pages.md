---
"@pagewell/render": minor
---

Add the themed page renderer: `renderPage` draws a whole document with the site's theme (SEO head, brand CSS, platform CSS, the theme's layout and route template), with the starter theme, the platform parts (language links, pager, picture, logo, search and contact forms, newsletter and request forms, charts, click-to-load players), pick mode for the editor's preview, and the site data of each route made from rows the caller reads (`siteBase`, `pageData`, `postRouteData`, `categoryRouteData`). Values print through a small own HTML tag instead of `hono/html` (ADR 0023). Now depends on `@pagewell/i18n`.
