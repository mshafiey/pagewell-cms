import { getSettings, updateSettings } from "@pagewell/core";
import { definePlugin } from "@pagewell/plugin-sdk";
import { type AnalyticsSettings, AnalyticsSettingsSchema } from "./settings.js";

export { type AnalyticsSettings, AnalyticsSettingsSchema } from "./settings.js";

/**
 * Visitor numbers from Cloudflare Web Analytics or GA4. It keeps the settings, checked by its schema;
 * the counter tag on public pages comes with the page-head extension point (not in the contract yet).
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
  permissions: [{ permission: "analytics:manage", roles: ["owner", "admin"] }],
  settings: AnalyticsSettingsSchema,
  setup(ctx) {
    ctx.admin.extension({ route: "", label: "Analytics" });
    ctx.routes.admin({
      method: "GET",
      path: "/settings",
      permission: "analytics:manage",
      async handler({ deps }) {
        const stored = (await getSettings(deps)).settings.pluginSettings.analytics;
        const parsed = AnalyticsSettingsSchema.safeParse(stored);
        return { settings: parsed.success ? parsed.data : null };
      },
    });
    ctx.routes.admin<AnalyticsSettings>({
      method: "PUT",
      path: "/settings",
      permission: "analytics:manage",
      input: AnalyticsSettingsSchema,
      async handler({ input, deps, actor }) {
        const { pluginSettings } = (await getSettings(deps)).settings;
        // People only, audited, and the live site version moves (the settings service checks all three).
        await updateSettings(deps, actor, { pluginSettings: { ...pluginSettings, analytics: input } });
        return { settings: input };
      },
    });
  },
});
