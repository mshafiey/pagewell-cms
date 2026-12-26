---
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/plugin-sdk": minor
"@pagewell/knowledge": patch
---

A plugin can keep single item pages from search engines until they are ready: `closedForSearch` on a content type's `page`. Core marks them `noindex` and leaves them out of the sitemap; visitors still see them.
