import type {
  Brand,
  CategoryColor,
  CategoryIcon,
  HeadTag,
  Locale,
  MediaVariantWidth,
  Settings,
  SiteTextKey,
  Verification,
} from "@pagewell/schemas";
import type { ShownList } from "./lists.js";

// What the caller (the public server, the admin preview) hands the page renderer: plain data, already
// published and checked. The renderer reads no database and knows no host.

/** `srcset`: from `mediaSrcset`, only when smaller copies are stored. `share`: from `shareImageUrl`, for `og:image`. */
export type MediaRef = {
  url: string;
  srcset?: string;
  share?: string;
  alt?: string;
  width?: number;
  height?: number;
};
/** `children`: the second level of a menu. */
export type NavLink = { label: string; href: string; children?: readonly NavLink[] };

/** A post in a list. `href` is made by `cardOf`, so the address rules stay in one place. */
export type PostCard = {
  href: string;
  title: string;
  summary?: string;
  /** Category name, shown above the title. */
  kicker?: string;
  /** Colour and icon of that category (set by the owner; both can be empty). */
  category?: { color: CategoryColor | null; icon: CategoryIcon | null };
  publishedAt: string;
  cover?: MediaRef;
};

export type RenderContext = {
  locale: Locale;
  /** `url` is the site origin without a trailing slash, for canonical and Open Graph links. */
  site: { name: string; url: string };
  /** Site texts for what a section does not say itself. Missing until the owner saves them. */
  siteTexts?: Readonly<Partial<Record<SiteTextKey, string>>>;
  /** The words of the plugins that are on, in this locale: `appWords.<plugin>.<key>` (ADR 0059). */
  appWords?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** The `main` menu, shown in the header. */
  menu: readonly NavLink[];
  /** The `footer` menu. */
  footerMenu?: readonly NavLink[];
  /** `search`: the search page. */
  links: { home: string; search?: string };
  /** The site's main language, for `hreflang="x-default"`. */
  defaultLocale?: Locale;
  /** Lists by id, for the sections that show one. */
  lists?: Readonly<Record<string, ShownList>>;
  /** Media by id, for sections, the logo and rich text. */
  media: Readonly<Record<string, MediaRef>>;
  /** Live pages only: search engine ownership codes, written as meta tags on the home page. */
  verification?: Verification;
  /** Live pages only: the tags of the plugins that are on (core checked them against the allow-list). */
  headTags?: readonly HeadTag[];
  /** Live pages only: the public key of the captcha. Visitor forms say they are off without it. */
  captchaSiteKey?: string;
  /** A site on the developer's own computer without that key: its visitor forms send with no bot check. */
  captchaOff?: true;
  /** Admin preview only: every part carries its address (`pick.ts`). */
  pick?: boolean;
};

/** A category as pages show it. */
export type SiteCategory = {
  name: string;
  slug: string;
  icon: CategoryIcon | null;
  color: CategoryColor | null;
};

/** A published post as a list shows it: the row the public read side returns. */
export type CardRow = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  publishedAt: string;
  categoryId: string | null;
  coverKey: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
  /** Widths of the cover's stored smaller copies; missing = none. */
  coverVariants?: readonly MediaVariantWidth[] | null;
  /** What is in the cover photo, in the page's language when the photo has it. */
  coverAlt?: string | null;
};

/** The shared part of every page in one language, made by the caller from published rows. */
export type SiteView = {
  settings: Settings;
  brand: Brand;
  ctx: RenderContext;
  categories: ReadonlyMap<string, SiteCategory>;
};

/** Page meta for the head. `path` is the canonical path; `alternates` lists the same page in other languages. */
export type Seo = {
  title: string;
  description?: string;
  path: string;
  image?: string;
  type?: "website" | "article";
  publishedAt?: string;
  /** When the live content last changed (`dateModified`), if later than `publishedAt`. */
  modifiedAt?: string;
  /** Writer's display name, for the article's structured data. */
  author?: string;
  alternates?: readonly { locale: Locale; path: string }[];
  noindex?: boolean;
  /**
   * A plugin's schema.org node for this page, already checked (`StructuredDataSchema`). On an article
   * its `@type` and extra properties go on the core `Article` node, whose own facts win.
   */
  structuredData?: Readonly<Record<string, unknown>>;
};
