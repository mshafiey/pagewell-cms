import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema, PathSchema, requiredText } from "./common.js";
import { MAX_PAGE_SIZE } from "./pagination.js";

// Query strings of the public read API (`/api/public/*`). Strict caps: anyone on the internet can call these.

export const PublicSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  locale: LocaleSchema.optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(10),
  offset: z.coerce.number().int().min(0).max(500).default(0),
});
export type PublicSearchQuery = z.infer<typeof PublicSearchQuerySchema>;

/** A position in a list, `<time>|<id>`: the list makes it, the caller sends it back unchanged. */
const CursorSchema = z
  .string()
  .max(64)
  .regex(/^[0-9T:.-]+Z\|[0-9A-HJKMNP-TV-Z]{26}$/, "Invalid cursor");

/** Newest first; the cursor's time is the post's `publishedAt`. */
export const PublicPostsQuerySchema = z.object({
  locale: LocaleSchema,
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(10),
  cursor: CursorSchema.optional(),
});
export type PublicPostsQuery = z.infer<typeof PublicPostsQuerySchema>;

/** `post`, `page` or a plugin content type (`<plugin id>:<name>`). */
const FEED_TYPE = /^(?:post|page|[a-z][a-z0-9-]{0,39}:[a-z][a-z0-9-]{0,30})$/;

/**
 * The published-items feed (ADR 0062), oldest change first. `since` starts at a time (normalized,
 * so it compares with stored times); `cursor` continues after the last item of a page. Not both.
 */
export const PublicFeedQuerySchema = z
  .object({
    locale: LocaleSchema,
    type: z.string().regex(FEED_TYPE, "Invalid type").default("post"),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
    since: DateTimeSchema.transform((s) => new Date(s).toISOString()).optional(),
    cursor: CursorSchema.optional(),
  })
  .refine((q) => !(q.since && q.cursor), "Give since or cursor, not both");
export type PublicFeedQuery = z.infer<typeof PublicFeedQuerySchema>;

/** What a plugin's `page.feed` gives for one item, checked before the feed shows it (ADR 0062). */
export const ItemFeedEntrySchema = z.object({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(500).optional(),
  image: IdSchema.optional(),
});

export const PublicRedirectQuerySchema = z.object({ path: PathSchema });
export type PublicRedirectQuery = z.infer<typeof PublicRedirectQuerySchema>;

// Body of `POST /api/public/contact`. `website` is a honeypot: real visitors never fill it (hidden field).
// Control characters other than tab, line feed and carriage return, and bidi overrides (they can spoof the admin view).
export const hasControlChars = (s: string) =>
  Array.from(s).some((ch) => {
    const code = ch.charCodeAt(0);
    const bidi = (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
    return (code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127 || bidi;
  });

export const ContactSubmitSchema = z.object({
  name: requiredText(100),
  email: z.string().trim().toLowerCase().max(254).email(),
  message: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .refine((s) => !hasControlChars(s), "Contains control characters"),
  locale: LocaleSchema,
  captchaToken: z.string().min(1).max(2048),
  website: z.string().max(200).optional(),
});
export type ContactSubmit = z.infer<typeof ContactSubmitSchema>;

// Body of `POST /api/public/plugins/<id>/forms/<name>`: the core part of a plugin's visitor form.
// The plugin's own schema checks `fields`; the size cap of the whole body keeps `fields` small.
export const PluginFormSubmitSchema = z.strictObject({
  fields: z.unknown(),
  captchaToken: z.string().min(1).max(2048),
  website: z.string().max(200).optional(),
});
export type PluginFormSubmit = z.infer<typeof PluginFormSubmitSchema>;
