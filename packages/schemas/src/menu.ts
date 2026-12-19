import { z } from "zod";
import { HrefSchema, IdSchema, LocaleSchema, requiredText, SlugSchema } from "./common.js";

// Links point at content by id, so a slug change never breaks a menu.
export const MenuTargetSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.enum(["page", "post", "category"]), id: IdSchema }),
  z.strictObject({ kind: z.literal("url"), href: HrefSchema }),
]);
export type MenuTarget = z.infer<typeof MenuTargetSchema>;

/** The most letters of a menu link's words. */
export const MENU_LABEL_MAX = 60;
const MenuLinkSchema = z.strictObject({ label: requiredText(MENU_LABEL_MAX), target: MenuTargetSchema });

/** Two levels only: a third level is rejected, not dropped. */
export const MenuItemSchema = MenuLinkSchema.extend({
  children: z.array(MenuLinkSchema).max(20).default([]),
});
export type MenuItem = z.infer<typeof MenuItemSchema>;

export const MenuSchema = z.object({
  id: IdSchema,
  /** Theme place, e.g. `main` or `footer`. */
  key: SlugSchema,
  locale: LocaleSchema,
  items: z.array(MenuItemSchema).max(30),
});
export type Menu = z.infer<typeof MenuSchema>;

export const CreateMenuInputSchema = MenuSchema.omit({ id: true });
export type CreateMenuInput = z.infer<typeof CreateMenuInputSchema>;

export const UpdateMenuInputSchema = CreateMenuInputSchema.pick({ items: true });
export type UpdateMenuInput = z.infer<typeof UpdateMenuInputSchema>;
