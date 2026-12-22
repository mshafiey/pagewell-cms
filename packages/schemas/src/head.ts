import { z } from "zod";

// Tags a plugin may add to the <head> of live pages (ADR 0038). An allow-list: a script file, a meta tag
// with a name, or a preconnect hint. No inline script or style, no `http-equiv`, no event handlers: every
// value is an attribute value the renderer escapes, and the page CSP still decides.

/** A host name as the CSP lists it: lowercase letters, digits, hyphens and dots, no scheme or port. */
export const HeadHostSchema = z
  .string()
  .max(100)
  .regex(/^(?=.{1,100}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/, "Invalid host");

/** An `https:` address without user info or a fragment; its host must be one the plugin declared. */
const HttpsUrlSchema = z
  .string()
  .max(500)
  .regex(/^https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9._~%/+-]*)?(\?[A-Za-z0-9._~%&=+-]*)?$/, "Use an https address");

/** A script file of a plugin that the site serves itself (ADR 0081). */
const OwnScriptSchema = z
  .string()
  .regex(/^\/api\/public\/plugins\/[a-z0-9-]{1,60}\/scripts\/[a-z0-9-]{1,30}\.js$/);

/** Plain one-line text: no control characters. Escaped when it is printed. */
const AttrValueSchema = z
  .string()
  .max(500)
  .regex(/^[^\p{Cc}]*$/u, "No control characters");

export const HeadScriptSchema = z.strictObject({
  kind: z.literal("script"),
  src: z.union([HttpsUrlSchema, OwnScriptSchema]),
  async: z.boolean().optional(),
  defer: z.boolean().optional(),
  /** `data-*` attributes the script reads, e.g. a site token. */
  data: z
    .record(z.string().regex(/^data-[a-z][a-z0-9-]{0,40}$/, "Use data-* names"), AttrValueSchema)
    .optional(),
});

/** Names the platform writes itself (or that change how the page behaves) stay the platform's. */
const RESERVED_META = new Set(["viewport", "description", "robots", "referrer", "color-scheme", "generator"]);

export const HeadMetaSchema = z.strictObject({
  kind: z.literal("meta"),
  name: z
    .string()
    .regex(/^[a-z][a-z0-9:._-]{0,60}$/, "Invalid meta name")
    .refine((name) => !RESERVED_META.has(name), "This meta name is the platform's"),
  content: AttrValueSchema.max(300),
});

export const HeadLinkSchema = z.strictObject({
  kind: z.literal("link"),
  rel: z.enum(["preconnect", "dns-prefetch"]),
  href: HttpsUrlSchema,
});

export const HeadTagSchema = z.discriminatedUnion("kind", [HeadScriptSchema, HeadMetaSchema, HeadLinkSchema]);
export type HeadTag = z.infer<typeof HeadTagSchema>;

/** The most tags one plugin adds to a page. */
export const HEAD_TAGS_MAX = 5;

/** The host of an address `HttpsUrlSchema` passed: what stands between `https://` and the path or query. */
export const headUrlHost = (url: string): string => url.slice("https://".length).split(/[/?]/)[0] ?? "";
