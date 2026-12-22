import type { Locale, RichTextDoc } from "@pagewell/schemas";
import type { Assets } from "../../ports/assets.js";
import { memoryAssets } from "../../ports/assets.js";
import {
  listRef,
  photoRef,
  type Sample,
  type SampleBusiness,
  type SamplePhoto,
  type SamplePost,
  type SampleSites,
} from "./sample.js";
import type { SampleSource } from "./sandbox.service.js";

// Test-only: two tiny sample sites for the sandbox mechanism, with their photos as tiny WebP stand-ins.
// The real sample sites and their tests are in `@pagewell/samples` (ADR 0071).

const each = <T>(make: (locale: Locale) => T): Record<Locale, T> => ({
  en: make("en"),
  fa: make("fa"),
  de: make("de"),
});
const text = (words: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: words }] }],
});
const photo = (n: number, file: string): SamplePhoto => ({
  ref: photoRef(n),
  file,
  width: 1600,
  height: 1000,
  alt: each((l) => `The picture ${file} in ${l}`),
});
const post = (key: string, daysAgo: number, cover: SamplePhoto, more: Partial<SamplePost> = {}) => ({
  key,
  daysAgo,
  cover,
  t: each((l) => ({
    title: `${key} ${l}`,
    slug: key,
    summary: `About ${key}`,
    body: text(`Body of ${key}`),
  })),
  ...more,
});
const business: SampleBusiness = each(() => ({
  about: "A made-up business.",
  offers: [{ name: "Tea", note: "Hot" }],
  audience: "Testers.",
  goals: ["More tests"],
  tone: ["calm"],
  say: ["in plain words"],
  neverSay: ["leading"],
  example: "The kettle is on.",
  askFirst: "Prices.",
}));

const DESK = photo(1, "company/desk");
const TEAM = photo(2, "company/team");
const company: Sample = {
  preset: "company",
  business,
  brand: {
    look: { accent: "#4f46e5", base: "studio", font: "studio", size: "md", corners: "soft", kicker: "code" },
  },
  photos: [DESK, TEAM],
  categories: [{ key: "guides", t: each(() => ({ name: "Guides", slug: "guides" })) }],
  tags: [{ key: "tips", t: each(() => ({ name: "Tips", slug: "tips" })) }],
  authors: [
    { key: "ada", name: "Ada Example" },
    { key: "bo", name: "Bo Example" },
  ],
  posts: [
    post("first-guide", 1, DESK, { author: "ada", category: "guides", tags: ["tips"] }),
    post("second-guide", 2, TEAM, { author: "bo", category: "guides" }),
    post("third-guide", 3, DESK),
  ],
  pages: [
    {
      key: "home",
      home: true,
      t: each((l) => ({
        title: "Home",
        slug: "home",
        blocks: [
          { type: "hero", data: { mediaId: DESK.ref, heading: `Welcome ${l}` } },
          { type: "list-numbers", data: { listId: listRef(0) } },
        ],
      })),
    },
    {
      key: "about",
      t: each(() => ({
        title: "About",
        slug: "about",
        blocks: [{ type: "list-people", data: { listId: listRef(1) } }],
      })),
    },
  ],
  lists: [
    {
      type: "numbers",
      t: each(() => ({ name: "In numbers" })),
      entries: [{ t: each(() => ({ value: "12", label: "cups a day" })) }],
    },
    {
      type: "people",
      t: each(() => ({ name: "Team" })),
      entries: [{ mediaId: TEAM.ref, t: each(() => ({ name: "Ada Teapot", role: "Founder" })) }],
    },
  ],
  menu: [
    { label: each((l) => `About ${l}`), to: { page: "about" } },
    { label: each((l) => `Guides ${l}`), to: { category: "guides" } },
  ],
  footerMenu: [
    {
      label: each(() => "Company"),
      to: { page: "about" },
      children: [
        { label: each(() => "About us"), to: { page: "about" } },
        { label: each(() => "Guides"), to: { category: "guides" } },
      ],
    },
  ],
};

const LAKE = photo(1, "personal/lake");
const personal: Sample = {
  preset: "personal",
  business,
  brand: {
    look: { accent: "#4d6b3c", base: "moss", font: "moss", size: "md", corners: "round", kicker: "line" },
  },
  photos: [LAKE],
  categories: [],
  posts: [post("lake-walk", 1, LAKE)],
  pages: [
    {
      key: "home",
      home: true,
      t: each((l) => ({
        title: "Notes",
        slug: "notes",
        blocks: [{ type: "hero", data: { mediaId: LAKE.ref, heading: `Notes ${l}` } }],
      })),
    },
  ],
  menu: [{ label: each(() => "Notes"), to: { page: "home" } }],
};

export const testSites: SampleSites = { personal, company };

const WEBP = new Uint8Array([
  ...new TextEncoder().encode("RIFF"),
  8,
  0,
  0,
  0,
  ...new TextEncoder().encode("WEBPVP8X"),
]);

/** Every photo file of the test samples, in the three widths the sandbox reads. */
export const sampleFiles: Assets = memoryAssets(
  Object.fromEntries(
    Object.values(testSites).flatMap((s) =>
      s.photos.flatMap((p) => ["", "-480", "-960"].map((w) => [`samples/${p.file}${w}.webp`, WEBP] as const)),
    ),
  ),
);

export const testSamples: SampleSource = { sites: testSites, files: sampleFiles };
