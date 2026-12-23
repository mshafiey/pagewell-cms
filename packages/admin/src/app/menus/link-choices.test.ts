import { MENU_LABEL_MAX, type Page } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { choiceOf, LABEL_MAX, type Linkable, linkChoices, nameOf, OTHER, targetOf } from "./link-choices";

const page = (id: string, status: string, titles: Record<string, string>) =>
  ({
    id,
    status,
    translations: Object.entries(titles).map(([locale, title]) => ({ locale, title })),
  }) as unknown as Page;

const site: Linkable = {
  pages: [page("P1", "published", { en: "About", fa: "درباره ما" }), page("P2", "draft", { en: "Prices" })],
  posts: [],
  categories: [
    {
      id: "C1",
      parentId: null,
      icon: null,
      color: null,
      translations: [{ locale: "fa", name: "سفر", slug: "سفر" }],
    },
  ],
};

describe("what a menu link can open", () => {
  it("has words as long as the server allows", () => {
    expect(LABEL_MAX).toBe(MENU_LABEL_MAX);
  });

  it("is listed in the language of the menu, with what is not live or not translated marked", () => {
    expect(linkChoices(site, "fa")).toEqual([
      {
        group: "Pages",
        choices: [
          { value: "home", name: "Home page" },
          { value: "page:P1", name: "درباره ما" },
          { value: "page:P2", name: "Prices (not in this language) (not live yet)" },
        ],
      },
      { group: "Categories", choices: [{ value: "category:C1", name: "سفر" }] },
    ]);
  });

  it("goes to the menu and back without change", () => {
    for (const value of ["home", "page:P1", "post:X", "category:C1", OTHER]) {
      expect(choiceOf(targetOf(value, "fa"), "fa")).toBe(value);
    }
    expect(targetOf("home", "fa")).toEqual({ kind: "url", href: "/fa/" });
  });

  it("gives a new link its title in the language of the menu", () => {
    expect(nameOf(site, { kind: "page", id: "P1" }, "fa")).toBe("درباره ما");
    expect(nameOf(site, { kind: "page", id: "P2" }, "fa")).toBe("");
    expect(nameOf(site, { kind: "category", id: "C1" }, "fa")).toBe("سفر");
  });
});
