import { z } from "zod";

/** GA4 measurement id, for example `G-ABC123XYZ9`. The page script checks it again. */
export const MEASUREMENT_ID = /^G-[A-Z0-9]{4,12}$/;

/**
 * Settings of the analytics plugin (`settings.pluginSettings.analytics`). Ids are checked tightly: they
 * end up in a script. `none` (the default) adds no counter. A site token is public, not a secret.
 */
export const AnalyticsSettingsSchema = z
  .strictObject({
    provider: z.enum(["none", "cloudflare", "ga4"]).default("none"),
    /** Cloudflare Web Analytics site token (32 hex characters). */
    token: z
      .string()
      .regex(/^[a-f0-9]{32}$/, "Invalid token")
      .optional(),
    measurementId: z.string().regex(MEASUREMENT_ID, "Invalid measurement id").optional(),
  })
  .superRefine((s, ctx) => {
    if (s.provider === "cloudflare" && !s.token)
      ctx.addIssue({ code: "custom", path: ["token"], message: "Add the Cloudflare site token" });
    if (s.provider === "ga4" && !s.measurementId)
      ctx.addIssue({ code: "custom", path: ["measurementId"], message: "Add the GA4 measurement id" });
  });
export type AnalyticsSettings = z.infer<typeof AnalyticsSettingsSchema>;
