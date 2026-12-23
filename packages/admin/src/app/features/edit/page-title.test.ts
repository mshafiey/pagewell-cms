import type { PagePart } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { pageTitleChanges, slugsIn } from "./page-title";

const page = {
  translations: [
    { locale: "en", title: "New page", slug: "page-7m80y7", blocks: [] },
    { locale: "fa", title: "صفحه تازه", slug: "page-7m80y7", blocks: [] },
  ],
} as unknown as PagePart;
const link = (label: string, id = "P") => ({ label, target: { kind: "page" as const, id }, children: [] });
const fresh = { items: [link("Home", "H"), link("New page")], slugs: ["about"] };

describe("the first title of a new page names it (31.24 S6)", () => {
  it("names its address and its starting menu link, in this language", () => {
    expect(pageTitleChanges("P", page, "Cakes", "en", fresh)).toEqual([
      { op: "set_page", page: "P", locale: "en", fields: { title: "Cakes", slug: "cakes" } },
      { op: "set_menu_item", menu: "main", locale: "en", at: [1], item: { label: "Cakes" } },
    ]);
  });

  it("changes only the title of a page that is live, and never takes another page's address", () => {
    expect(pageTitleChanges("P", page, "Cakes", "en")).toEqual([
      { op: "set_page", page: "P", locale: "en", fields: { title: "Cakes" } },
    ]);
    const [own] = pageTitleChanges("P", page, "About", "en", fresh);
    expect(own).toEqual({ op: "set_page", page: "P", locale: "en", fields: { title: "About" } });
  });

  it("keeps a menu link the owner named themselves", () => {
    const named = { items: [link("Our cakes")], slugs: [] };
    expect(pageTitleChanges("P", page, "Cakes", "en", named)).toHaveLength(1);
  });

  it("finds the other pages' addresses in one language", () => {
    const pages = [
      { id: "P", translations: [{ locale: "en", slug: "mine" }] },
      {
        id: "Q",
        translations: [
          { locale: "en", slug: "about" },
          { locale: "fa", slug: "درباره" },
        ],
      },
    ];
    expect(slugsIn(pages, "en", "P")).toEqual(["about"]);
  });
});
