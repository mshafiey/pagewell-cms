import { definePlugin, screenFields } from "@pagewell/plugin-sdk";
import { CONSENT_SCRIPT } from "./consent-script.js";
import { ANALYTICS_GUIDE } from "./guide.js";
import { APP_ID, CONSENT_FILE, counterTags } from "./head.js";
import { CLOUDFLARE, GOOGLE } from "./hosts.js";
import { type AnalyticsSettings, AnalyticsSettingsSchema } from "./settings.js";

export { type AnalyticsSettings, AnalyticsSettingsSchema } from "./settings.js";

/**
 * Visitor numbers from Cloudflare Web Analytics or Google Analytics 4. Core keeps the settings and draws
 * their form; while the app is on, live pages get the chosen counter. Google waits for the visitor's yes.
 */
export const analytics = definePlugin({
  id: APP_ID,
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
      scriptHosts: [CLOUDFLARE.script, GOOGLE.script],
      connectHosts: [...CLOUDFLARE.connect, ...GOOGLE.connect],
      scripts: { [CONSENT_FILE]: CONSENT_SCRIPT },
      tags: (settings) => counterTags(settings as AnalyticsSettings),
    });
    ctx.guides.add(ANALYTICS_GUIDE);
  },
});
