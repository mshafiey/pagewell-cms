import { type Brand, DEFAULT_AI_ACCESS, type Locale, LocaleSchema, type Settings } from "@pagewell/schemas";

/** The look of a new site until the owner picks one. */
export const DEFAULT_BRAND: Brand = {
  look: { accent: "#2456d6", base: "white", font: "modern", size: "md", corners: "soft" },
};

// A new site starts with the first supported locale; site setup sets the owner's languages and
// the real site name.
// (A Zod enum always has at least one member.)
const FIRST_LOCALE = LocaleSchema.options[0] as Locale;

/** What a new site uses until the owner changes something. Stored rows override it per key. */
export const DEFAULT_SETTINGS: Settings = {
  siteName: [{ locale: FIRST_LOCALE, name: "My site" }],
  locales: [FIRST_LOCALE],
  defaultLocale: FIRST_LOCALE,
  brand: DEFAULT_BRAND,
  featureFlags: {},
  plugins: {},
  verification: {},
  aiAccess: DEFAULT_AI_ACCESS,
  pluginSettings: {},
};

/** The brand visitors see: the stored one, else the default look. */
export const liveBrand = ({ brand }: Settings): Brand => brand ?? DEFAULT_BRAND;
