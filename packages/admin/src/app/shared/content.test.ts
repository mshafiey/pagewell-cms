import { describe, expect, it } from "vitest";
import { contentTabs, entryTitle, tabFilter, tintFor } from "./content";

describe("content helpers", () => {
  it("builds the status tabs with counts, All without the trash", () => {
    const tabs = contentTabs({ draft: 2, in_review: 1, scheduled: 3, published: 4, trash: 5, aiDraft: 1 });
    expect(tabs.map((t) => [t.id, t.count])).toEqual([
      ["all", 10],
      ["draft", 2],
      ["ai", 1],
      ["review", 1],
      ["scheduled", 3],
      ["published", 4],
      ["trash", 5],
    ]);
    expect(contentTabs(null).every((t) => t.count === undefined)).toBe(true);
  });

  it("maps tabs to list filters", () => {
    expect(tabFilter("all")).toEqual({});
    expect(tabFilter("ai")).toEqual({ status: "draft", ai: true });
    expect(tabFilter("trash")).toEqual({ trashed: true });
  });

  it("prefers the English title and gives the same id the same tint", () => {
    const fa = { locale: "fa" as const, title: "سلام" };
    expect(entryTitle({ translations: [fa, { locale: "en", title: "Hi" }] })).toBe("Hi");
    expect(entryTitle({ translations: [fa] })).toBe("سلام");
    expect(entryTitle({ translations: [] })).toBe("(untitled)");
    expect(tintFor("01ABC")).toBe(tintFor("01ABC"));
  });
});
