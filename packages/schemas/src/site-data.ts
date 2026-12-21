import { z } from "zod";
import { IdSchema, LocaleSchema } from "./common.js";
import { ListTypeSchema } from "./list.js";

// Site data: the whole website in one language, as plain data. It is what the owner's AI reads with
// `get_site_data` and what a theme's templates see. No HTML except fields whose names end in "Html": the server
// makes those (rich text, pictures), never the owner or the AI.

export const SITE_DATA_VERSION = "site-data@1" as const;
/** Posts in the whole-site data (the newest); `postCount` says how many there are. */
export const SITE_DATA_POSTS = 50;

/** The route types a theme has templates for. `routes` lists the addresses; not-found has none. */
export const ROUTE_TYPES = ["home", "page", "post", "category", "search", "not-found"] as const;
export const RouteTypeSchema = z.enum(ROUTE_TYPES);
export type RouteType = z.infer<typeof RouteTypeSchema>;

const Text = z.string().max(20_000);
const Url = z.string().max(2_000);

export const SiteDataLinkSchema = z.object({
  label: Text,
  url: Url,
  get children() {
    return z.array(SiteDataLinkSchema).optional();
  },
});

/**
 * A photo: its address, size and alt text in this language. `srcset`: the stored smaller copies and
 * the original with their widths (`/a-480.webp 480w, /a.webp 1600w`); missing when there are none.
 */
export const SiteDataPhotoSchema = z.object({
  url: Url,
  srcset: z.string().max(2_000).optional(),
  alt: Text.optional(),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
});

/** A page section: its kind and its fields. Rich text comes as `<field>Html`, a photo id as `photo`. */
export const SiteDataSectionSchema = z.looseObject({ id: z.string().max(64), kind: z.string().max(40) });

export const SiteDataPageSchema = z.object({
  id: IdSchema,
  url: Url,
  title: Text,
  isHome: z.boolean(),
  seoTitle: Text.optional(),
  seoDescription: Text.optional(),
  sections: z.array(SiteDataSectionSchema),
});

const NamedLinkSchema = z.object({ id: IdSchema, name: Text, url: Url });

/** A post as a card; the post route adds `bodyHtml`. */
export const SiteDataPostSchema = z.object({
  id: IdSchema,
  slug: z.string().max(200),
  url: Url,
  title: Text,
  summary: Text.optional(),
  publishedAt: z.string().max(40),
  /** The day it was published, in words of this language (Jalali in Persian). */
  date: Text,
  category: NamedLinkSchema.nullable(),
  cover: SiteDataPhotoSchema.optional(),
});

export const SiteDataListSchema = z.object({
  id: IdSchema,
  type: ListTypeSchema,
  name: Text,
  text: Text.optional(),
  /** The type's words in this language (e.g. prices: name, price, text); on a page also its photo, link, email
   *  and stars. */
  entries: z.array(
    z.looseObject({
      id: IdSchema,
      photo: SiteDataPhotoSchema.optional(),
      url: Url.optional(),
      linkLabel: Text.optional(),
      email: Text.optional(),
      stars: z.number().int().optional(),
    }),
  ),
});

export const SiteDataSchema = z.object({
  version: z.literal(SITE_DATA_VERSION),
  locale: LocaleSchema,
  dir: z.enum(["ltr", "rtl"]),
  /** Every language of the site, with its home address. */
  locales: z.array(z.object({ locale: LocaleSchema, name: Text, url: Url, current: z.boolean() })),
  site: z.object({
    name: Text,
    url: Url,
    slogan: Text.optional(),
    address: Text.optional(),
    phone: Text.optional(),
    email: Text.optional(),
  }),
  menus: z.object({ main: z.array(SiteDataLinkSchema), footer: z.array(SiteDataLinkSchema) }),
  routes: z.array(z.object({ path: Url, type: RouteTypeSchema, id: z.string().max(64).optional() })),
  pages: z.array(SiteDataPageSchema),
  /** The newest posts as cards (at most `SITE_DATA_POSTS`); `postCount` is how many there are. */
  posts: z.array(SiteDataPostSchema),
  postCount: z.number().int(),
  categories: z.array(NamedLinkSchema),
  /** Tags filter a category's posts; they have no address of their own. */
  tags: z.array(z.object({ id: IdSchema, name: Text })),
  lists: z.record(z.string(), SiteDataListSchema),
  /** Logo, colours and fonts; the same values are CSS variables `--brand-*` on the page. */
  brand: z.object({
    logo: SiteDataPhotoSchema.optional(),
    colours: z.object({ background: Text, ink: Text, accent: Text }),
    fonts: z.object({ heading: Text, body: Text }),
    mode: z.enum(["light", "dark"]),
  }),
  /** Opening hours, Monday first, in words of this language; empty when the site has none. */
  hours: z.array(z.object({ day: Text, time: Text, closed: z.boolean() })),
  /** The theme's fixed words in this language ("Read more", "Search", ...). */
  words: z.record(z.string(), z.string()),
  /** Each plugin's own words in this language: `appWords.<plugin>.<key>` ("Correction", ...). */
  appWords: z.record(z.string(), z.record(z.string(), z.string())),
});
export type SiteData = z.infer<typeof SiteDataSchema>;
export type SiteDataPage = z.infer<typeof SiteDataPageSchema>;
export type SiteDataPost = z.infer<typeof SiteDataPostSchema>;
export type SiteDataList = z.infer<typeof SiteDataListSchema>;
export type SiteDataPhoto = z.infer<typeof SiteDataPhotoSchema>;
export type SiteDataSection = z.infer<typeof SiteDataSectionSchema>;

/** The AI's `get_site_data`. No `route`: the map; with one: that route's whole data; `schema`: the shape. */
export const McpGetSiteDataInputSchema = z.strictObject({
  language: LocaleSchema.optional().describe("A site language; default: the main one"),
  route: z
    .string()
    .max(300)
    .startsWith("/")
    .optional()
    .describe('An address from the map\'s `routes`, like "/en/" or "/en/about/"'),
  schema: z.boolean().optional().describe("true: answer the JSON Schema of the site data instead"),
});
