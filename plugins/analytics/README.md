# @pagewell/plugin-analytics

A first-party Pagewell plugin: visitor numbers from Cloudflare Web Analytics or Google Analytics 4.
Its settings (`settings.pluginSettings.analytics`) are checked by `AnalyticsSettingsSchema`.
While it is on, live pages get the Cloudflare counter script (`head.add`; the page CSP allows
`static.cloudflareinsights.com` and `cloudflareinsights.com`). GA4 needs an inline setup script,
which the page CSP does not allow, so it adds no tag yet (ADR 0038).

```ts
import { analytics } from "@pagewell/plugin-analytics";
// pagewell.config.ts: plugins: [analytics]
```

Core keeps its settings (ADR 0039): owners and admins set them in the admin panel at
`/apps/analytics/settings`, or with `GET` and `PUT /api/admin/plugins/analytics/settings`
(`settings:manage`, audited). The default `provider: "none"` adds no counter. The AI cannot change them.
