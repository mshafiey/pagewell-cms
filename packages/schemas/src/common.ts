import { z } from "zod";

/**
 * The content languages Pagewell supports; a site's settings choose which of them it uses.
 * This is the one list of codes in this package. It must match `LOCALES` in `@pagewell/i18n`
 * (a test checks it), so code asks for locales instead of naming one.
 */
export const LocaleSchema = z.enum(["en", "fa", "de"]);
export type Locale = z.infer<typeof LocaleSchema>;

// Lowercase letters of any script (so Persian slugs work), digits, single hyphens between parts.
// ZWNJ is not allowed: `slugify` in @pagewell/i18n turns it into a hyphen.
const SLUG_PATTERN = /^[\p{Ll}\p{Lo}\p{Nd}]+(?:-[\p{Ll}\p{Lo}\p{Nd}]+)*$/u;

const INVALID_SLUG = "Invalid slug: use small letters, numbers and single dashes, for example my-first-post";
const HALF_SPACE = "\u200c";
const HALF_SPACE_SLUG = "Invalid slug: it has a half-space (ZWNJ, U+200C). Put a single dash in its place";
export const SlugSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(SLUG_PATTERN, {
    error: (issue) => (String(issue.input).includes(HALF_SPACE) ? HALF_SPACE_SLUG : INVALID_SLUG),
  });
export type Slug = z.infer<typeof SlugSchema>;

/** ULID: 26 Crockford base32 characters. */
export const IdSchema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, "Invalid id");
export type Id = z.infer<typeof IdSchema>;

/** Route param `:id`. */
export const IdParamSchema = z.object({ id: IdSchema });

/** ISO 8601 time in UTC. */
export const DateTimeSchema = z.iso.datetime();

/** `baseRevision` is the `updatedAt` the person saw; changed since → conflict. */
export const BaseRevisionSchema = z.object({ baseRevision: DateTimeSchema.optional() });

/** Workflow: draft → in_review → scheduled → published. Trash is a separate `trashedAt` time. */
export const ContentStatusSchema = z.enum(["draft", "in_review", "scheduled", "published"]);
export type ContentStatus = z.infer<typeof ContentStatusSchema>;

// Control characters and invisible format characters (bidi overrides, isolates) allow spoofing.
// Persian needs ZWNJ/ZWJ (U+200C/D) and LRM/RLM (U+200E/F), so those stay allowed.
const UNSAFE_CHARS = /\p{Cc}|(?![\u200C-\u200F])\p{Cf}/u;
// The same, but a line feed is allowed (one item per line). Carriage returns stay refused.
const UNSAFE_MULTILINE = /(?!\n)\p{Cc}|(?![\u200C-\u200F])\p{Cf}/u;
const UNSAFE_MESSAGE = "Contains invisible or control characters";

function safeText(max: number, unsafe = UNSAFE_CHARS) {
  return z
    .string()
    .trim()
    .max(max)
    .refine((s) => !unsafe.test(s), UNSAFE_MESSAGE);
}

/** Fields that hold words a visitor reads: written per language (translation and preview tools find them). */
const WORDS = z.registry<{ words: true }>();
export const wordsField = <T extends z.ZodType>(schema: T): T => {
  WORDS.add(schema, { words: true });
  return schema;
};
export const isWordsField = (schema: z.ZodType): boolean => WORDS.has(schema);

/** Required single-line text, trimmed. */
export function requiredText(max: number) {
  return wordsField(safeText(max).refine((s) => s.length > 0, "Required"));
}

// A tag, end tag, comment or declaration starts with `<` and then a letter, `/`, `!` or `?`.
const MARKUP = /<[a-z/!?]/i;

/** True when text holds something a browser could read as markup. Plain `a < b` is fine. */
export const hasMarkup = (s: string): boolean => MARKUP.test(s);

/** Required single-line text a visitor sends: trimmed, plain text only (raw HTML is never stored). */
export function plainText(max: number) {
  return safeText(max)
    .refine((s) => s.length > 0, "Required")
    .refine((s) => !hasMarkup(s), "Plain text only, no HTML");
}

/** Optional single-line text, trimmed; may be empty. */
export function optionalText(max: number) {
  return wordsField(safeText(max).optional());
}

/** Optional text over several lines a visitor sends (`\n` only): plain text, no HTML; may be empty. */
export function plainMultiline(max: number) {
  return safeText(max, UNSAFE_MULTILINE).refine((s) => !hasMarkup(s), "Plain text only, no HTML");
}

/** Optional text over several lines (`\n` only), rendered escaped: line breaks a reader sees, or one item per line. */
export function multilineText(max: number) {
  return wordsField(safeText(max, UNSAFE_MULTILINE).optional());
}

// Site path: one leading slash, no "//" (protocol-relative), no backslash, spaces or invisible characters.
const PATH_PATTERN = /^\/(?!\/)[^\s\\\p{Cc}\p{Cf}]*$/u;

export const PathSchema = z.string().max(500).regex(PATH_PATTERN, "Invalid path");

// No user info: `https://bank.example@evil.example` would show one host and open another.
const NO_USERINFO = /^https?:\/\/[^/?#@]+(?:[/?#]|$)/i;

/** Digits only, so nothing else can hide in it: `tel:+491234567`. */
const PHONE_LINK = /^tel:\+?\d{3,15}$/;

/** Link target: a site path, an absolute http(s) URL or a phone number. Blocks `javascript:` and friends. */
export const HrefSchema = z.union(
  [
    PathSchema,
    z.string().regex(PHONE_LINK, "Invalid phone number"),
    z
      .url({ protocol: /^https?$/, hostname: z.regexes.domain })
      .max(2000)
      .regex(NO_USERINFO, "Invalid URL"),
  ],
  // A plain "Invalid input" tells an AI client nothing; this tells it what to send instead.
  {
    error: "Use a site path (/about) or a full link (https://example.com); a phone number is tel:+491234567",
  },
);
export type Href = z.infer<typeof HrefSchema>;

type WithLocale = z.ZodObject<{ locale: typeof LocaleSchema }>;

/** A list with at most one entry per locale (may be empty). */
export function perLocale<T extends WithLocale>(item: T) {
  return z
    .array(item)
    .max(LocaleSchema.options.length)
    .refine(
      (list) => new Set(list.map((t) => t.locale)).size === list.length,
      "Each locale may appear only once",
    );
}

/** Translations: at least one, one per locale. */
export function translations<T extends WithLocale>(item: T) {
  return perLocale(item).min(1);
}

/** Record with a cap on the number of keys. */
export function cappedRecord<K extends z.ZodType<string>, V extends z.ZodType>(key: K, value: V, max = 50) {
  return z.record(key, value).refine((r) => Object.keys(r).length <= max, `At most ${max} entries`);
}

/** Array of ids without repeats. */
export function uniqueIds(max: number) {
  return z
    .array(IdSchema)
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate ids");
}
