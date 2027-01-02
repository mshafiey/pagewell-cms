import type { Page, Post } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { NO_TEXT_CHANGE, pageChanges, postChanges, postOtherChanges } from "./review-changes.js";

// The change summary of the review view (pure).
const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});
const post = (...translations: { locale: string; title: string; text: string; summary?: string }[]) =>
  ({
    translations: translations.map(({ text, ...t }) => ({ ...t, slug: "s", body: doc(text) })),
  }) as unknown as Post;
const B = (n: number) => `01JC00000000000000000000B${n}`;
const hero = (n: number, heading: string) => ({ id: B(n), type: "hero", data: { heading } });
const page = (locale: string, title: string, blocks: unknown[]) =>
  ({ translations: [{ locale, title, slug: "s", blocks }] }) as unknown as Page;

describe("review change summary", () => {
  it("a new post: every part is new, per language", () => {
    const changes = postChanges(
      null,
      post({ locale: "en", title: "Hello", text: "First line", summary: "Sum" }),
    );
    expect(changes).toEqual([
      {
        locale: "en",
        changes: [
          { label: "Title", kind: "new", before: [], after: ["Hello"] },
          { label: "Summary", kind: "new", before: [], after: ["Sum"] },
          { label: "Text", kind: "new", before: [], after: ["First line"] },
          { label: "Address (slug)", kind: "new", before: [], after: ["s"] },
        ],
      },
    ]);
  });

  it("changed text shows before and after; a language without a change is left out", () => {
    const before = post(
      { locale: "en", title: "Hello", text: "Old text" },
      { locale: "fa", title: "Salam", text: "Matn" },
    );
    const after = post(
      { locale: "en", title: "Hello", text: "New text" },
      { locale: "fa", title: "Salam", text: "Matn" },
    );
    expect(postChanges(before, after)).toEqual([
      {
        locale: "en",
        changes: [{ label: "Text", kind: "changed", before: ["Old text"], after: ["New text"] }],
      },
    ]);
  });

  it("page blocks: added, changed and removed, by block id", () => {
    const before = page("en", "About", [hero(1, "Keep"), hero(2, "Old"), hero(3, "Gone")]);
    const after = page("en", "About", [
      hero(1, "Keep"),
      hero(2, "New"),
      { id: B(4), type: "divider", data: {} },
    ]);
    expect(pageChanges(before, after)[0]?.changes).toEqual([
      { label: "Section: hero", kind: "changed", before: ["Old"], after: ["New"] },
      { label: "Section: divider", kind: "new", before: [], after: [] },
      { label: "Section: hero", kind: "removed", before: ["Gone"], after: [] },
    ]);
    expect(pageChanges(before, before)).toEqual([]);
  });

  it("sections in another order, and a photo changed together with the text, are not silent", () => {
    const before = page("en", "About", [hero(1, "One"), hero(2, "Two")]);
    const photo = { ...hero(1, "First"), data: { heading: "First", mediaId: B(9) } };
    expect(pageChanges(before, page("en", "About", [hero(2, "Two"), photo]))[0]?.changes).toEqual([
      { label: "Section: hero", kind: "changed", before: ["One"], after: ["First"] },
      { label: "Section: hero", kind: "changed", before: [], after: [NO_TEXT_CHANGE] },
      { label: "Order of the sections", kind: "changed", before: ["1", "2"], after: ["2", "1"] },
    ]);
  });

  it("a change that is not text is never silent: photo, slug, Google fields, cover and tags", () => {
    const photo = (mediaId: string) => ({ id: B(1), type: "text-image", data: { heading: "Us", mediaId } });
    const before = page("en", "About", [photo(B(8))]);
    const after = page("en", "About", [photo(B(9))]);
    Object.assign(after.translations[0] as object, { slug: "new-address", seoTitle: "Buy now" });
    expect(pageChanges(before, after)[0]?.changes).toEqual([
      { label: "Section: text-image", kind: "changed", before: [], after: [NO_TEXT_CHANGE] },
      { label: "Address (slug)", kind: "changed", before: ["s"], after: ["new-address"] },
      { label: "Google title", kind: "new", before: [], after: ["Buy now"] },
    ]);
    const meta = (coverMediaId: string | null, tagIds: string[]) =>
      ({ ...post({ locale: "en", title: "T", text: "x" }), coverMediaId, categoryId: null, tagIds }) as Post;
    expect(postOtherChanges(meta(null, []), meta(B(1), [B(2)]))).toEqual(["Cover photo", "Tags"]);
    expect(postOtherChanges(meta(B(1), []), meta(B(1), []))).toEqual([]);
    const marked = (featured: boolean) => ({ ...meta(null, []), featured });
    expect(postOtherChanges(null, marked(false))).toEqual([]);
    expect(postOtherChanges(marked(true), marked(false))).toEqual(["Featured"]);
  });

  it("a chart shows each number beside its label, and a changed number before and after", () => {
    const chart = (series: string, ...points: [string, number[]][]) => ({
      id: B(1),
      type: "chart",
      data: { kind: "bar", series, points: points.map(([label, values]) => ({ label, values })) },
    });
    const visits = (may: number) => page("fa", "آمار", [chart("", ["اردیبهشت", [may]], ["خرداد", [7.5]])]);
    expect(pageChanges(null, visits(12))[0]?.changes[1]?.after).toEqual([
      "bar",
      "اردیبهشت: 12",
      "خرداد: 7.5",
    ]);
    expect(pageChanges(visits(12), visits(13))[0]?.changes).toEqual([
      {
        label: "Section: chart",
        kind: "changed",
        before: ["bar", "اردیبهشت: 12", "خرداد: 7.5"],
        after: ["bar", "اردیبهشت: 13", "خرداد: 7.5"],
      },
    ]);
    const sales = page("en", "Sales", [chart("Online\nShop", ["May", [12, 5]], ["June", [9, 0]])]);
    expect(pageChanges(null, sales)[0]?.changes[1]?.after).toEqual([
      "bar",
      "Online",
      "Shop",
      "May: Online 12, Shop 5",
      "June: Online 9, Shop 0",
    ]);
  });

  it("ids inside a block are not shown as text; a new page lists its sections", () => {
    const withPhoto = {
      id: B(1),
      type: "text-image",
      data: { heading: "Us", mediaId: B(9), items: [{ title: "One" }] },
    };
    expect(pageChanges(null, page("fa", "درباره", [withPhoto]))).toEqual([
      {
        locale: "fa",
        changes: [
          { label: "Title", kind: "new", before: [], after: ["درباره"] },
          { label: "Section: text-image", kind: "new", before: [], after: ["Us", "One"] },
          { label: "Address (slug)", kind: "new", before: [], after: ["s"] },
        ],
      },
    ]);
  });
});
