import { z } from "zod";
import { LocaleSchema, requiredText } from "./common.js";

// First-time setup: three questions for a new, empty site (the look comes later, from the chat with the AI).

/** The site types core can set up. A business type (news, gallery, ...) comes with its own plugin. */
export const SiteTypeSchema = z.enum(["blog", "company"]);
export type SiteType = z.infer<typeof SiteTypeSchema>;

/** `POST /api/admin/site-setup`. The first language is the default one. */
export const SiteSetupInputSchema = z.strictObject({
  name: requiredText(100),
  locales: z
    .array(LocaleSchema)
    .min(1)
    .max(LocaleSchema.options.length)
    .refine((l) => new Set(l).size === l.length, "Each language once"),
  type: SiteTypeSchema,
  samples: z.boolean(),
});
export type SiteSetupInput = z.infer<typeof SiteSetupInputSchema>;
