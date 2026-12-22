import {
  BlockSchema,
  BrandSchema,
  BusinessProfileSchema,
  type Locale,
  LocaleSchema,
  MenuItemSchema,
  PageTranslationSchema,
  PostTranslationSchema,
  TermTranslationSchema,
} from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { parseBlocks } from "../../blocks/registry.js";
import { SAMPLE_BUSINESS } from "./samples/business.js";
import { SAMPLES } from "./samples/index.js";
import { sampleRows } from "./sandbox.rows.js";
import { photoIds } from "./sandbox.test-utils.js";

// Every sample, in every locale Pagewell supports, passes the same checks as real content. A schema
// or block change that breaks a sample fails here: update the sample with the change.
const ALL = LocaleSchema.options;
let n = 0;
const newId = () => `01KPWS${String(++n).padStart(20, "0")}`;
const ctx = {
  locales: ALL,
  defaultLocale: ALL[0] as Locale,
  newId,
  now: "2026-11-23T10:00:00.000Z",
  authorId: "01JC00000000000000000000A1",
};
/** Words of a block that look like a list's rows: samples keep rows in lists, not in sections. */
const ROW_BLOCKS = ["team", "faq", "stats", "timeline", "steps", "testimonials"];

describe.each(Object.values(SAMPLES))("sample $preset", (sample) => {
  const mediaIds = photoIds(sample, newId);
  const rows = sampleRows(sample, { ...ctx, mediaIds, missingPhotos: new Set(), itemIds: new Map() });

  it("has every locale for every post, page, category and menu", () => {
    expect(rows.postTranslations).toHaveLength(sample.posts.length * ALL.length);
    expect(rows.pageTranslations).toHaveLength(sample.pages.length * ALL.length);
    const keys = sample.footerMenu ? ["main", "footer"] : ["main"];
    expect(rows.menus.map((m) => `${m.key}:${m.locale}`)).toEqual(
      keys.flatMap((k) => ALL.map((l) => `${k}:${l}`)),
    );
  });

  it("passes the content schemas and the block registry", () => {
    for (const t of rows.postTranslations) expect(PostTranslationSchema.safeParse(t).error).toBeUndefined();
    for (const t of rows.categoryTranslations)
      expect(TermTranslationSchema.safeParse(t).error).toBeUndefined();
    for (const t of rows.pageTranslations) {
      expect(PageTranslationSchema.safeParse(t).error).toBeUndefined();
      expect(parseBlocks(t.blocks, { strict: true }).ok).toBe(true);
    }
    for (const m of rows.menus)
      for (const item of m.items) expect(MenuItemSchema.safeParse(item).error).toBeUndefined();
  });

  it("keeps rows in lists, and every list is shown on a page", () => {
    const blocks = rows.pageTranslations.flatMap((t) => t.blocks);
    expect(blocks.filter((b) => ROW_BLOCKS.includes(b.type))).toEqual([]);
    const shown = new Set(blocks.map((b) => b.data.listId));
    expect(rows.lists.length).toBeGreaterThan(0);
    for (const list of rows.lists) expect(shown.has(list.id)).toBe(true);
  });

  it("has unique slugs per locale and one home page", () => {
    for (const locale of ALL) {
      const slugs = [...rows.postTranslations, ...rows.pageTranslations]
        .filter((t) => t.locale === locale)
        .map((t) => t.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
    expect(rows.pages.filter((p) => p.isHome)).toHaveLength(1);
  });

  it("brings a valid brand and a valid Business and voice profile", () => {
    expect(BrandSchema.safeParse(sample.brand).success).toBe(true);
    const texts = ALL.map((locale) => ({ locale, ...SAMPLE_BUSINESS[sample.preset][locale] }));
    expect(BusinessProfileSchema.safeParse({ texts }).error).toBeUndefined();
  });

  it("gives every photo an alt text in every locale", () => {
    for (const p of sample.photos) for (const locale of ALL) expect(p.alt[locale].length).toBeGreaterThan(10);
  });

  it("uses only its own photos, and every photo is used", () => {
    const used = new Set<string>([
      ...rows.posts.flatMap((p) => (p.coverMediaId ? [p.coverMediaId] : [])),
      ...Array.from(
        JSON.stringify(rows.pageTranslations).matchAll(/"mediaId":"(\w+)"/g),
        (m) => m[1] as string,
      ),
    ]);
    expect([...used].sort()).toEqual([...mediaIds.values()].sort());
  });

  it("indexes every published post and page in every locale", () => {
    expect(rows.index).toHaveLength(sample.posts.length + sample.pages.length);
    for (const entry of rows.index) expect(entry.rows.map((r) => r.locale)).toEqual(ALL);
  });
});

describe("all samples together", () => {
  it("show every core block type on some page; rows only through lists", () => {
    const all = Object.values(SAMPLES);
    for (const locale of ALL) {
      const used = new Set(all.flatMap((s) => s.pages.flatMap((p) => p.t[locale].blocks.map((b) => b.type))));
      const types = BlockSchema.options
        .map((o) => o.shape.type.value)
        .filter((t) => !ROW_BLOCKS.includes(t) && !t.startsWith("list-"));
      expect(types.filter((t) => !used.has(t))).toEqual([]);
    }
  });
});
