import { describe, expect, it } from "vitest";
import { type PageWords, pageChanges } from "./page-changes";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const fa: PageWords = { locale: "fa", title: "درباره", slug: "about", seoDescription: "" };
const en: PageWords = { locale: "en", title: "About", slug: "about", seoDescription: "" };

describe("pageChanges", () => {
  it("makes no change when nothing differs", () => {
    expect(pageChanges(ID, [fa, en], [fa, en])).toEqual([]);
  });

  it("sends only the changed fields of each changed language, right-to-left and left-to-right", () => {
    const after = [
      { ...fa, title: " درباره ما " },
      { ...en, seoDescription: "Who we are" },
    ];
    expect(pageChanges(ID, [fa, en], after)).toEqual([
      { op: "set_page", page: ID, locale: "fa", fields: { title: "درباره ما" } },
      { op: "set_page", page: ID, locale: "en", fields: { seoDescription: "Who we are" } },
    ]);
  });
});
