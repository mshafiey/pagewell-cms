# @pagewell/plugin-analytics

A first-party Pagewell plugin: visitor numbers from Cloudflare Web Analytics or Google Analytics 4.
It keeps its settings (`settings.pluginSettings.analytics`), checked by `AnalyticsSettingsSchema`.
The counter tag on public pages comes with the page-head extension point, which the plugin
contract does not have yet (ADR 0029).

```ts
import { analytics } from "@pagewell/plugin-analytics";
// pagewell.config.ts: plugins: [analytics]
```

| Admin route (`/api/admin/plugins/analytics`) | Permission         | What it does                     |
| -------------------------------------------- | ------------------ | -------------------------------- |
| `GET /settings`                              | `analytics:manage` | The saved settings, or `null`    |
| `PUT /settings`                              | `analytics:manage` | Saves checked settings (audited) |

`analytics:manage` goes to owners and admins; the AI never gets it.
