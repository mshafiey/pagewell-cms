import { z } from "zod";
import { IdSchema, LocaleSchema, optionalText, requiredText, SlugSchema, translations } from "./common.js";

export const TermTranslationSchema = z.object({
  locale: LocaleSchema,
  name: requiredText(80),
  slug: SlugSchema,
  description: optionalText(300),
});
export type TermTranslation = z.infer<typeof TermTranslationSchema>;

/** Line icons a category (and a card or an app tile) can show. */
export const CATEGORY_ICONS = [
  "news",
  "city",
  "cloud",
  "leaf",
  "bike",
  "food",
  "sport",
  "music",
  "work",
  "school",
  "health",
  "vote",
  "shop",
  "form",
  "chat",
] as const;
export const CATEGORY_COLORS = ["violet", "mint", "sun", "sky", "rose", "slate"] as const;

export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const CategorySchema = z.object({
  id: IdSchema,
  parentId: IdSchema.nullable(),
  icon: z.enum(CATEGORY_ICONS).nullable(),
  color: z.enum(CATEGORY_COLORS).nullable(),
  translations: translations(TermTranslationSchema),
});
export type Category = z.infer<typeof CategorySchema>;

export const CreateCategoryInputSchema = CategorySchema.omit({ id: true }).extend({
  parentId: IdSchema.nullable().optional(),
  icon: z.enum(CATEGORY_ICONS).nullable().optional(),
  color: z.enum(CATEGORY_COLORS).nullable().optional(),
});
export type CreateCategoryInput = z.infer<typeof CreateCategoryInputSchema>;

export const UpdateCategoryInputSchema = CreateCategoryInputSchema.partial();
export type UpdateCategoryInput = z.infer<typeof UpdateCategoryInputSchema>;

export const TagSchema = z.object({
  id: IdSchema,
  translations: translations(TermTranslationSchema),
});
export type Tag = z.infer<typeof TagSchema>;

export const CreateTagInputSchema = TagSchema.omit({ id: true });
export type CreateTagInput = z.infer<typeof CreateTagInputSchema>;

export const UpdateTagInputSchema = CreateTagInputSchema.partial();
export type UpdateTagInput = z.infer<typeof UpdateTagInputSchema>;
