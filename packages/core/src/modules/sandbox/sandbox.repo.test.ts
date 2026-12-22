import { BrandSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { createTestDb } from "../../testing/index.js";
import type { Sample } from "./sample.js";
import { loadStatements } from "./sandbox.repo.js";
import { sampleRows } from "./sandbox.rows.js";
import { testSites } from "./sandbox.test-utils.js";

type Sql = { toSQL(): { params: unknown[] } };
let n = 0;
const newId = () => `01KPWS${String(++n).padStart(20, "0")}`;

/** The test sample with every kind of row many times over, more than any real sample has. */
function bigSample(): Sample {
  const s = testSites.company;
  const many = <T extends { key: string }>(rows: readonly T[] = []) =>
    rows.flatMap((row) => Array.from({ length: 30 }, (_, i) => ({ ...row, key: `${row.key}-${i}` })));
  const posts = many(s.posts).map(({ author, category, tags, ...p }) => ({
    ...p,
    ...(author && { author: `${author}-0` }),
    ...(category && { category: `${category}-0` }),
    ...(tags && { tags: tags.map((tag) => `${tag}-0`) }),
  }));
  return {
    ...{ ...s, posts, pages: many(s.pages), categories: many(s.categories), tags: many(s.tags) },
    authors: many(s.authors),
    lists: Array.from({ length: 30 }, () => s.lists ?? []).flat(),
    menu: [],
    footerMenu: [],
  };
}

describe("loadStatements", () => {
  it("binds at most 100 values per statement", async () => {
    const sample = bigSample();
    const db = await createTestDb();
    const now = "2026-11-23T10:00:00.000Z";
    const ctx = { locales: ["en", "fa", "de"] as const, defaultLocale: "en" as const, newId, now };
    const rows = sampleRows(sample, {
      ...ctx,
      authorId: newId(),
      mediaIds: new Map(sample.photos.map((p) => [p.ref, newId()])),
      missingPhotos: new Set(),
      itemIds: new Map(),
    });
    const load = {
      rows,
      photos: { media: [], mediaTranslations: [] },
      brand: BrandSchema.parse(sample.brand),
      profile: { texts: [], documents: [] },
      state: { preset: sample.preset, startedAt: now, media: [] },
      userId: newId(),
      items: Array.from({ length: 25 }, (_, i) => ({
        ...{ id: newId(), type: "demo:thing", locale: "en", slug: `thing-${i}`, draft: {}, published: {} },
        ...{ publishedAt: now, createdBy: "u", createdAt: now, updatedBy: "u", updatedAt: now },
      })),
      itemIndex: Array.from({ length: 25 }, () => ({
        type: "item" as const,
        id: newId(),
        rows: [{ locale: "en", title: "Thing", body: "A sample thing" }],
      })),
    };
    const counts = loadStatements(db, load).map((s) => (s as unknown as Sql).toSQL().params.length);
    expect(Math.max(...counts)).toBeLessThanOrEqual(100);
  });
});
