import { LIST_TYPES } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { BLOCK_FORMS } from "../pages/block-forms";
import { describePart, type PreviewParts, sectionName } from "./parts.logic";

const page: PreviewParts = {
  page: "P1",
  title: "Visit",
  sections: [
    { id: "top", type: "header" },
    { id: "A", type: "hero" },
    { id: "B", type: "cards" },
    { id: "C", type: "list-prices", list: "L1" },
    { id: "D", type: "latest-posts" },
    { id: "E", type: "list-hours", list: "gone" },
  ],
  lists: [{ id: "L1", type: "prices", name: "Our menu" }],
};
const part = (address: string) => describePart(address, page);

describe("describePart", () => {
  it.each([
    ["s:A", "Welcome", "page"],
    ["s:A.data.heading", "Main title", "page"],
    ["s:A.data.cta.label", "Button", "page"],
    ["s:A.data.mediaId", "Photo", "page"],
    ["s:B.data.heading", "Section title", "page"],
    ["s:B.data.cards.1", "Card", "page"],
    ["s:B.data.cards.1.title", "Title", "page"],
    ["s:C", "Price list", "page"],
    ["menu:main.2.0", "Menu link", "site"],
    ["texts.slogan", "Slogan", "site"],
    ["look.hours", "Opening hours", "site"],
    ["list:L1.name", "Name of the list", "content"],
    ["list:L1.i:E1", "Price", "content"],
    ["list:L1.i:E1.name", "What", "content"],
    ["list:L1.i:E1.photo", "Photo", "content"],
    ["post:P9", "Post", "content"],
    ["post:P9.title", "Post title", "content"],
    ["category:C1.name", "Category name", "content"],
    ["page:P1.title", "Page title", "page"],
  ])("%s is “%s” (%s)", (address, name, reach) => {
    expect(part(address)).toMatchObject({ name, reach });
  });

  it("says where it comes from, and opens that place", () => {
    expect(part("s:A")?.where).toBe("Only on “Visit”");
    expect(describePart("s:A", { ...page, title: "" })?.where).toBe("Only on “Front page”");
    expect(part("s:C")).toMatchObject({
      hint: "Shows your list “Our menu”.",
      open: { query: { list: "L1" } },
    });
    expect(part("s:D")).toMatchObject({
      hint: "New posts appear here by themselves.",
      open: { link: "/posts" },
    });
    expect(part("s:E")).toMatchObject({ hint: "No list chosen yet." });
    expect(part("s:E")?.open).toBeUndefined();
    expect(part("texts.phone")?.open?.link).toBe("/settings");
    expect(part("post:P9.title")?.open?.link).toBe("/posts/P9");
  });

  it("knows no address of another page", () => {
    for (const address of ["s:Z", "s:Z.data.heading", "nope", ""]) expect(part(address)).toBeUndefined();
  });

  it("has a name for every kind of section", () => {
    for (const type of [...Object.keys(BLOCK_FORMS), ...LIST_TYPES.map((t) => `list-${t}`)]) {
      expect(sectionName(type), type).not.toBe("Section");
    }
  });
});
