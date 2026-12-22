import { z } from "zod";
import { BrandSchema, LookSchema, OpeningHoursSchema, TimeZoneSchema } from "./brand.js";
import { DateTimeSchema, IdSchema, type Locale, LocaleSchema, SlugSchema } from "./common.js";
import { LIST_CHANGES, ListSchema, type ListType } from "./list.js";
import { MenuItemSchema, MenuSchema } from "./menu.js";
import { CreatePageInputSchema, PageTranslationSchema } from "./page.js";
import { SITE_TEXT_KEYS } from "./settings.js";
import { ThemeFileChangesSchema, ThemeSchema } from "./theme.js";

// The test preview: one place where the whole website is changed before a person applies it.

export type SitePart =
  | { kind: "look" | "texts" | "theme" }
  | { kind: "menu"; menu: string; locale: Locale }
  | { kind: "page" | "list"; id: string };

/** The part a key names, or null: `look`, `texts`, `theme`, `menu:<key>:<locale>`, `page:<id>`, `list:<id>`. */
export function parseSitePartKey(key: string): SitePart | null {
  if (key === "look" || key === "texts" || key === "theme") return { kind: key };
  const [kind, name, language, ...more] = key.split(":");
  if ((kind === "page" || kind === "list") && language === undefined) {
    const id = IdSchema.safeParse(name);
    return id.success ? { kind, id: id.data } : null;
  }
  const menu = SlugSchema.safeParse(name);
  const locale = LocaleSchema.safeParse(language);
  if (kind !== "menu" || !menu.success || !locale.success || more.length > 0) return null;
  return { kind, menu: menu.data, locale: locale.data };
}
export const SitePartKeySchema = z
  .string()
  .max(300)
  .refine((k) => parseSitePartKey(k) !== null, "Unknown part of the website");

/** What the preview stores for each kind of part: always the whole new value. */
export const SITE_PART_DATA = {
  /** The brand, stored in the settings row `brand`. */
  look: BrandSchema,
  menu: MenuSchema,
  page: CreatePageInputSchema,
  list: ListSchema,
  /** The whole theme; no row = the site has no theme yet. */
  theme: ThemeSchema,
} as const;
export type LookPart = z.infer<typeof SITE_PART_DATA.look>;
export type PagePart = z.infer<typeof SITE_PART_DATA.page>;

/** Changes of one call, and how many different parts they may touch (CPU time and database queries per request). */
export const SITE_CHANGES_MAX = 30;
export const SITE_CHANGE_PARTS_MAX = 8;
/** Changed parts in the whole preview, and the size of one part (JSON characters). */
export const SITE_DRAFT_PARTS_MAX = 200;
export const SITE_PART_SIZE_MAX = 200_000;

const pageRef = z.union([z.literal("front"), IdSchema]).describe('A page id, or "front" for the front page');
const section = { page: IdSchema.describe("The page's id"), section: IdSchema.describe("The section's id") };
const after = (id: z.ZodType<string>) =>
  id.nullable().optional().describe("Put it after this section; null = first; left out = last");
const menu = { menu: SlugSchema, locale: LocaleSchema };
const place = z.array(z.number().int().min(0).max(30)).min(1).max(2);
const at = place.describe("The place of the link: [2] is the third link, [2, 0] the first one below it");
// Own letters and digits only, so a path can never name `__proto__`.
const path = z
  .string()
  .max(200)
  .regex(/^[a-zA-Z][a-zA-Z0-9-]*(\.[a-zA-Z0-9-]+)*$/)
  .describe("`data.items.2.title`, or `hidden`");

/** What the preview shows: one page in one language. The same HTML fits a phone and a computer. */
export const SitePreviewQuerySchema = z.strictObject({
  page: pageRef.default("front"),
  locale: LocaleSchema,
});
export type SitePreviewQuery = z.infer<typeof SitePreviewQuerySchema>;

/** One page of the test preview, drawn, with what the editor needs to name its parts. */
export type SitePreviewHtml = {
  /** A whole document for a sandboxed frame. Every part carries its address in `data-r`. */
  html: string;
  /** The id of the page shown, or "front": a site without a Home page. */
  page: string;
  title: string;
  /** Every section of the page by its id. */
  sections: { id: string; type: string; list?: string }[];
  /** The lists this page shows, named in its language. */
  lists: { id: string; type: ListType; name: string }[];
  seen: Record<string, string>;
};

/** One small change of one part. `set` without a field leaves it as it is. */
export const SiteChangeSchema = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("set_theme"),
    theme: ThemeSchema.nullable().describe("The whole theme: its name and every file; null = no theme"),
  }),
  z.strictObject({
    op: z.literal("set_theme_files"),
    name: ThemeSchema.shape.name.optional().describe("A new name for the theme"),
    files: ThemeFileChangesSchema,
  }),
  z.strictObject({
    op: z.literal("set_look"),
    look: LookSchema.partial().optional(),
    hours: OpeningHoursSchema.nullable().optional(),
    timeZone: TimeZoneSchema.nullable().optional(),
  }),
  z.strictObject({
    op: z.literal("set_texts"),
    locale: LocaleSchema,
    texts: z.partialRecord(z.enum(SITE_TEXT_KEYS), z.string().max(200)),
  }),
  z.strictObject({
    op: z.literal("add_page"),
    id: IdSchema.optional().describe("A new id, when later changes of the same call need it"),
    translations: CreatePageInputSchema.shape.translations,
  }),
  z.strictObject({
    op: z.literal("set_page"),
    page: IdSchema,
    locale: LocaleSchema,
    fields: PageTranslationSchema.omit({ locale: true, blocks: true }).partial(),
  }),
  z.strictObject({ op: z.literal("remove_page"), page: IdSchema }),
  z.strictObject({
    op: z.literal("add_menu_item"),
    ...menu,
    item: MenuItemSchema,
    at: at.optional().describe("Left out = last"),
  }),
  z.strictObject({
    op: z.literal("set_menu_item"),
    ...menu,
    at,
    item: MenuItemSchema.pick({ label: true, target: true }).partial(),
  }),
  z.strictObject({
    op: z.literal("move_menu_item"),
    ...menu,
    at,
    to: place.describe("The new place, counted after the link was taken out"),
  }),
  z.strictObject({ op: z.literal("remove_menu_item"), ...menu, at }),
  // Whole parts at once: an AI proposal of a whole menu or of every language of a page.
  z.strictObject({
    op: z.literal("set_menu"),
    ...menu,
    items: MenuSchema.shape.items.describe("The whole new list of links"),
  }),
  z.strictObject({
    op: z.literal("replace_page"),
    page: IdSchema,
    translations: CreatePageInputSchema.shape.translations.describe(
      "Every language of the page, as it should be",
    ),
  }),
  z.strictObject({
    op: z.literal("add_section"),
    page: IdSchema,
    id: IdSchema.optional().describe("A new id, when later changes of the same call need it"),
    type: z.string().min(1).max(63),
    hidden: z.boolean().optional().describe("true: visitors do not see it yet"),
    data: z
      .partialRecord(LocaleSchema, z.record(z.string(), z.unknown()))
      .describe("The content in every language of the page"),
    after: after(IdSchema),
  }),
  z.strictObject({
    op: z.literal("set_section"),
    ...section,
    locale: LocaleSchema.optional().describe("Words: one language. Left out = every language of the page"),
    path,
    value: z.unknown().optional().describe("Left out = the field is emptied"),
  }),
  z.strictObject({
    op: z.literal("move_section"),
    ...section,
    after: after(IdSchema),
  }),
  z.strictObject({ op: z.literal("remove_section"), ...section }),
  ...LIST_CHANGES,
]);
export type SiteChange = z.infer<typeof SiteChangeSchema>;

/** `seen`: the `rev` of each part the caller looked at. Another `rev` now → refused, nothing is changed. */
export const ChangeSiteInputSchema = z.strictObject({
  changes: z.array(SiteChangeSchema).min(1).max(SITE_CHANGES_MAX),
  seen: z.record(SitePartKeySchema, z.string().max(40)),
});
export type ChangeSiteInput = z.infer<typeof ChangeSiteInputSchema>;

/** The step the caller saw as the newest one: undo, redo and Apply never touch something unseen. */
export const SiteStepInputSchema = z.strictObject({ step: IdSchema });
export const SitePartInputSchema = z.strictObject({ key: SitePartKeySchema });
/** The label of the step "Throw away changes" makes; the Apply dialog lists only what came after it. */
export const THROWN_AWAY_LABEL = "Changes thrown away";
/** No key = everything. */
export const ThrowAwayInputSchema = SitePartInputSchema.partial();
export const GoBackInputSchema = z.strictObject({ applied: IdSchema });

/** A part of the preview. `rev` goes back as `seen` with a change. */
export type SiteDraftPart = {
  key: string;
  rev: string;
  state: "new" | "changed" | "removed";
  /** The name of a page or list in each language (a removed one: its live name), for "What changed". */
  names: { locale: Locale; name: string }[];
  /** Somebody changed the live part after this change began: keep one of the two before Apply. */
  liveChanged: boolean;
};

/** One thing the check of the preview found: a list or a page (`id`; "home" when no page is the home page yet), and what is wrong with it. */
export type SiteCheckItem = { id: string; name: string; note: string };
/** What the check found, per language of the site. */
export type SiteCheckAnswer = Record<string, SiteCheckItem[]>;

export const SiteDraftStepSchema = z.object({
  id: IdSchema,
  label: z.string(),
  subject: z.string().nullable(),
  changes: z.number().int(),
  keys: z.array(z.string()),
  undone: z.boolean(),
  viaAi: z.boolean(),
  createdBy: IdSchema,
  createdAt: DateTimeSchema,
});
export type SiteDraftStep = z.infer<typeof SiteDraftStepSchema>;
