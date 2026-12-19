import { z } from "zod";
import { IdSchema } from "./common.js";

// The brand: the site's look, logo, opening hours and time zone. Stored in the settings row `brand`;
// the editor's Brand tab and the AI change it, every theme gets it as `{{brand.*}}` and CSS variables.

// Hex only: token values are written into CSS, so nothing that could close a rule gets in.
export const ColorSchema = z.string().regex(/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i, "Invalid color");

export const LOOK_BASES = ["white", "cream", "grey", "dark", "paper", "studio", "clay", "moss"] as const;
export const FONT_PAIRS = ["modern", "classic", "friendly", "paper", "studio", "clay", "moss"] as const;
export const LOOK_SIZES = ["sm", "md", "lg"] as const;
export const LOOK_CORNERS = ["sharp", "soft", "round"] as const;
/** Eight colour sets, each light and dark. A set gives the page and text colour; the accent is stored apart. */
export const COLOUR_SETS = ["tomato", "mono", "sea", "violet", "forest", "sun", "rose", "sand"] as const;
export const LOOK_MODES = ["light", "dark"] as const;
const OwnColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i, "A colour like #1f5f8b");
/** The small label above headings: plain caps, `// label` in a code font (Studio), or a short line before it. */
export const KICKER_STYLES = ["plain", "code", "line"] as const;

/** The site-wide look: one accent colour, a base, a font pair (each has a Latin and an Arabic-script font), size, corners. */
export const LookSchema = z.strictObject({
  accent: ColorSchema,
  base: z.enum(LOOK_BASES),
  font: z.enum(FONT_PAIRS),
  size: z.enum(LOOK_SIZES),
  corners: z.enum(LOOK_CORNERS),
  kicker: z.enum(KICKER_STYLES).optional(),
  set: z.enum(COLOUR_SETS).optional(),
  mode: z.enum(LOOK_MODES).optional(),
  /** Own page colour; the text colour is then chosen to be readable on it. */
  bg: OwnColorSchema.nullable().optional(),
  /** The brand's logo, a photo of the media library; missing or null: the header's logo, else the settings one. */
  logo: IdSchema.nullable().optional(),
});
export type Look = z.infer<typeof LookSchema>;

const TimeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

/** Opening hours of the site: one row per open day, ISO day 1 = Monday. A missing day is closed. */
export const OpeningHoursSchema = z
  .array(z.strictObject({ day: z.number().int().min(1).max(7), open: TimeSchema, close: TimeSchema }))
  .max(7)
  .refine((list) => new Set(list.map((h) => h.day)).size === list.length, "Each day once");
export type OpeningHours = z.infer<typeof OpeningHoursSchema>;

/** IANA time zone of the opening hours ("Europe/Berlin"): the browser works out "open now" in it. */
export const TimeZoneSchema = z
  .string()
  .max(64)
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone");

export const BrandSchema = z.strictObject({
  look: LookSchema,
  hours: OpeningHoursSchema.optional(),
  timeZone: TimeZoneSchema.optional(),
});
export type Brand = z.infer<typeof BrandSchema>;
