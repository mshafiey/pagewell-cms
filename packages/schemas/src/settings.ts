import { z } from "zod";
import { BrandSchema } from "./brand.js";
import { cappedRecord, LocaleSchema, optionalText, perLocale, requiredText, translations } from "./common.js";
import { PluginIdSchema, PluginStateSchema } from "./plugin.js";

const FeatureFlagKeySchema = z.string().regex(/^[a-z][a-zA-Z0-9]{0,39}$/, "Invalid flag name");

/** Site ownership codes for search engines. They end up in a meta tag, so only the code characters are allowed. */
const VerificationCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/, "Invalid code");
export const VerificationSchema = z.strictObject({
  google: VerificationCodeSchema.optional(),
  bing: VerificationCodeSchema.optional(),
});
export type Verification = z.infer<typeof VerificationSchema>;

/** AI crawler switches: `search` lets AI answer tools read the site (default on), `training` lets AI companies learn from it (default off). */
export const AiAccessSchema = z.strictObject({
  search: z.boolean().default(true),
  training: z.boolean().default(false),
});
export type AiAccess = z.infer<typeof AiAccessSchema>;
export const DEFAULT_AI_ACCESS: AiAccess = { search: true, training: false };

/**
 * Site texts: written once, shown wherever a section has no text of its own. The site name is the fourth one and
 * stays in `siteName`.
 */
export const SiteTextsSchema = perLocale(
  z.strictObject({
    locale: LocaleSchema,
    slogan: optionalText(160),
    address: optionalText(160),
    phone: optionalText(40),
  }),
);
export type SiteTexts = z.infer<typeof SiteTextsSchema>;
export const SITE_TEXT_KEYS = ["name", "slogan", "address", "phone"] as const;
export type SiteTextKey = (typeof SITE_TEXT_KEYS)[number];

const SettingsShape = {
  siteName: translations(z.object({ locale: LocaleSchema, name: requiredText(100) })),
  siteTexts: SiteTextsSchema.optional(),
  locales: z.array(LocaleSchema).min(1).max(LocaleSchema.options.length),
  defaultLocale: LocaleSchema,
  /** The brand: look with its logo, opening hours, time zone. Every theme gets it. */
  brand: BrandSchema.optional(),
  featureFlags: cappedRecord(FeatureFlagKeySchema, z.boolean()),
  plugins: PluginStateSchema,
  verification: VerificationSchema.optional(),
  aiAccess: AiAccessSchema.optional(),
  /** Tell Bing and other search engines (IndexNow) about each new, changed or removed page (ADR 0104). Missing: off. */
  tellSearchEngines: z.boolean().optional(),
  /** A site set up new shows "under construction" while it has no theme. Set by site setup only. */
  construction: z.boolean().optional(),
  /** Plugin id → that plugin's own settings. The plugin checks the content with its schema when it saves. */
  pluginSettings: cappedRecord(PluginIdSchema, z.record(z.string().max(40), z.unknown())).default({}),
};

export const SettingsSchema = z.object(SettingsShape).refine((s) => s.locales.includes(s.defaultLocale), {
  message: "Default locale must be one of the site locales",
  path: ["defaultLocale"],
});
export type Settings = z.infer<typeof SettingsSchema>;

// Cross-field rules (default locale in locales) need the merged settings; services check them.
export const UpdateSettingsInputSchema = z.strictObject(SettingsShape).partial();
export type UpdateSettingsInput = z.infer<typeof UpdateSettingsInputSchema>;

/**
 * What the admin settings route accepts. `pluginSettings` is written only by plugin routes, each with its own
 * schema and permission.
 */
export const SettingsRouteInputSchema = UpdateSettingsInputSchema.omit({
  pluginSettings: true,
  brand: true,
  construction: true,
});

/** Body of `PUT /api/admin/webhook`: the one address the site's signed webhook calls (ADR 0063). */
export const WebhookInputSchema = z.object({ url: z.string().trim().min(1).max(2000) }).strict();
export type WebhookInput = z.infer<typeof WebhookInputSchema>;

/** What is still temporary for the owner: "Your site" shows a reminder for each true one. */
export type TemporaryThings = {
  /** The site is on its host's free starter address, not on the owner's own name. */
  address: boolean;
  /** Sign-in emails come from a sender the operator shares between sites. */
  email: boolean;
};
