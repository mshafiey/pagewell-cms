import { z } from "zod";

/** Settings of the analytics plugin (`settings.pluginSettings.analytics`). Ids are checked tightly: they end up in a script. */
export const AnalyticsSettingsSchema = z.discriminatedUnion("provider", [
  z.strictObject({
    provider: z.literal("cloudflare"),
    /** Cloudflare Web Analytics site token (32 hex characters). */
    token: z.string().regex(/^[a-f0-9]{32}$/, "Invalid token"),
  }),
  z.strictObject({
    provider: z.literal("ga4"),
    /** GA4 measurement id, for example `G-ABC123XYZ9`. */
    measurementId: z.string().regex(/^G-[A-Z0-9]{4,12}$/, "Invalid measurement id"),
  }),
]);
export type AnalyticsSettings = z.infer<typeof AnalyticsSettingsSchema>;
