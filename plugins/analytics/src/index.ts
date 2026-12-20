import { definePlugin, screenFields } from "@pagewell/plugin-sdk";
import { CLOUDFLARE_HOSTS, counterTags } from "./head.js";
import { type AnalyticsSettings, AnalyticsSettingsSchema } from "./settings.js";

export { type AnalyticsSettings, AnalyticsSettingsSchema } from "./settings.js";

/**
 * Visitor numbers from Cloudflare Web Analytics or GA4. Core keeps its settings (the admin form and
 * `GET`/`PUT /settings`, owners and admins only), and while it is on, live pages get the Cloudflare
 * counter script (`head.add`).
 */
export const analytics = definePlugin({
  id: "analytics",
  version: "0.1.0",
  requires: "^0.1.0",
  plan: "free",
  about: {
    name: "Visitor numbers",
    what: "See how many people visit your site and which pages they read.",
    adds: "a visitor counter from Cloudflare or Google, set up in this app.",
    icon: "grid",
  },
  permissions: [],
  settings: AnalyticsSettingsSchema,
  settingsFields: screenFields(AnalyticsSettingsSchema, {
    provider: "Counter",
    token: "Cloudflare site token",
    measurementId: "GA4 measurement id",
  }),
  setup(ctx) {
    ctx.head.add({
      scriptHosts: [CLOUDFLARE_HOSTS.script],
      connectHosts: [CLOUDFLARE_HOSTS.connect],
      tags: (settings) => counterTags(settings as AnalyticsSettings | undefined),
    });
  },
});
