# @pagewell/plugin-analytics

A first-party Pagewell plugin: visitor numbers from Cloudflare Web Analytics or Google Analytics 4.
It keeps its settings (`settings.pluginSettings.analytics`), checked by `AnalyticsSettingsSchema`.
While it is on, live pages get the Cloudflare counter script (`head.add`; the page CSP allows
`static.cloudflareinsights.com` and `cloudflareinsights.com`). GA4 needs an inline setup script,
which the page CSP does not allow, so it adds no tag yet (ADR 0038).

```ts
import { analytics } from "@pagewell/plugin-analytics";
// pagewell.config.ts: plugins: [analytics]
```

| Admin route (`/api/admin/plugins/analytics`) | Permission         | What it does                     |
| -------------------------------------------- | ------------------ | -------------------------------- |
| `GET /settings`                              | `analytics:manage` | The saved settings, or `null`    |
| `PUT /settings`                              | `analytics:manage` | Saves checked settings (audited) |

`analytics:manage` goes to owners and admins; the AI never gets it.
