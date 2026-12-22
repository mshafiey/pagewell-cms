import type {
  Block,
  Brand,
  BusinessText,
  CategoryColor,
  CategoryIcon,
  LIST_WORDS,
  List,
  ListType,
  Locale,
  PresetId,
  RichTextDoc,
} from "@pagewell/schemas";

// A sample site for the sandbox. Plain typed data: every text is keyed by every locale Pagewell
// supports (`Record<Locale, …>`), so adding a locale is a type error until each sample has it.
// Ids are made when the sample loads; entries point at each other by `key` or by a placeholder id.

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type SampleBlock = DistributiveOmit<Block, "id">;
type PerLocale<T> = Record<Locale, T>;

export type SampleCategory = {
  key: string;
  icon?: CategoryIcon;
  color?: CategoryColor;
  t: PerLocale<{ name: string; slug: string; description?: string }>;
};

/**
 * A photo shipped as static files: `samples/<file>.webp` (1600 px wide) plus `-480` and `-960`
 * copies, read through the `Assets` port. Blocks point at it by `ref`, a placeholder id that gets
 * a fresh id at load.
 */
export type SamplePhoto = {
  ref: string;
  file: string;
  width: number;
  height: number;
  alt: PerLocale<string>;
};

// Placeholder ids have a valid id shape, so blocks pass their schemas before they load.
/** The placeholder id of the sample's n-th photo (from 1). */
export const photoRef = (n: number) => `0000000000PH${String(n).padStart(14, "0")}`;
/** The placeholder id of the sample's n-th category (from 0). */
export const categoryRef = (n: number) => `0000000000CT${String(n).padStart(14, "0")}`;
/** The placeholder id of the sample's n-th list (from 0): the `listId` of a `list-*` block. */
export const listRef = (n: number) => `0000000000LS${String(n).padStart(14, "0")}`;

/** Business and voice for the sample, per locale. "rules" stay the owner's own. */
export type SampleBusiness = PerLocale<Omit<BusinessText, "locale" | "rules">>;

export type SampleTag = { key: string; t: PerLocale<{ name: string; slug: string }> };

export type SamplePost = {
  key: string;
  /** Key of `Sample.authors`; without it the sandbox owner wrote it. */
  author?: string;
  category?: string;
  /** Keys of `Sample.tags`. */
  tags?: string[];
  cover?: Pick<SamplePhoto, "ref">;
  /** Days before the load time: the newest post is published first. */
  daysAgo: number;
  t: PerLocale<{ title: string; slug: string; summary: string; body: RichTextDoc }>;
};

export type SamplePage = {
  key: string;
  home?: true;
  t: PerLocale<{ title: string; slug: string; blocks: SampleBlock[] }>;
};

type Words<T extends ListType> = { [K in keyof (typeof LIST_WORDS)[T]]?: string } & { group?: string };
/** What is the same in every language: a photo, a link, an email or stars. */
type EntrySame = Pick<List["entries"][number], "mediaId" | "target" | "email" | "stars">;

/** A list of the sample (prices, people, questions …), shown by `list-<type>` blocks with `listRef`. */
export type SampleList = {
  [T in ListType]: {
    type: T;
    t: PerLocale<{ name: string; text?: string }>;
    entries: (EntrySame & { t: PerLocale<Words<T>> })[];
  };
}[ListType];

export type SampleMenuItem = {
  label: PerLocale<string>;
  to: { page: string } | { category: string } | { url: string };
  /** Footer menu only: a link with sub-links is one footer column. */
  children?: SampleMenuItem[];
};

/**
 * A named writer of sample posts: a disabled user whose email ends in `SAMPLE_AUTHOR_DOMAIN` (a
 * reserved `.invalid` domain), so it can never sign in; the sandbox deletes it on stop.
 */
export type SampleAuthor = { key: string; name: string };

export type Sample = {
  preset: PresetId;
  authors?: SampleAuthor[];
  photos: SamplePhoto[];
  categories: SampleCategory[];
  tags?: SampleTag[];
  posts: SamplePost[];
  pages: SamplePage[];
  lists?: SampleList[];
  menu: SampleMenuItem[];
  /** The "Bottom of site" menu; without it footers show the main menu. */
  footerMenu?: SampleMenuItem[];
  /** Its look, logo, opening hours and time zone. */
  brand: Brand;
};

/**
 * Rich text from parts: "## " a heading, "> " a quote, "* a | b" a bullet list (key facts), else a paragraph.
 */
export function doc(...parts: string[]): RichTextDoc {
  const text = (s: string) => [{ type: "text" as const, text: s }];
  const paragraph = (s: string) => ({ type: "paragraph" as const, content: text(s) });
  return {
    type: "doc",
    content: parts.map((p) => {
      if (p.startsWith("## "))
        return { type: "heading" as const, attrs: { level: 2 as const }, content: text(p.slice(3)) };
      if (p.startsWith("> ")) return { type: "blockquote" as const, content: [paragraph(p.slice(2))] };
      if (p.startsWith("* "))
        return {
          type: "bulletList" as const,
          content: p
            .slice(2)
            .split(" | ")
            .map((item) => ({ type: "listItem" as const, content: [paragraph(item)] })),
        };
      return paragraph(p);
    }),
  };
}
