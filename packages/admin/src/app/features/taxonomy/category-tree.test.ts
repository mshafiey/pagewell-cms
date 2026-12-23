import type { Category } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { allowedParents, flattenTree, nameHas, nameOf } from "./category-tree";

const cat = (id: string, parentId: string | null): Category => ({
  id,
  parentId,
  icon: null,
  color: null,
  translations: [{ locale: "en", name: id, slug: id }],
});
const tree = [cat("a", null), cat("b", "a"), cat("c", "b"), cat("z", null)];

describe("category tree", () => {
  it("orders parents first with depth", () => {
    expect(flattenTree(tree).map((r) => `${r.category.id}${r.depth}`)).toEqual(["a1", "b2", "c3", "z1"]);
  });
  it("names and finds a category in any language (22.11)", () => {
    const fa = { translations: [{ locale: "fa" as const, name: "اخبار روز", slug: "x" }] };
    expect(nameOf(fa)).toBe("اخبار روز"); // no English name: it still has a name in the list
    expect(nameHas(fa, "روز")).toBe(true);
    expect(nameHas(fa, "news")).toBe(false);
  });
  it("blocks cycles and depth over 3", () => {
    expect(allowedParents(tree, "a").map((r) => r.category.id)).toEqual([]);
    expect(allowedParents(tree, null).map((r) => r.category.id)).toEqual(["a", "b", "z"]);
    expect(allowedParents(tree, "z").map((r) => r.category.id)).toEqual(["a", "b"]);
  });
});
