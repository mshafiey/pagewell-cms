import type { Category } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { categoryChoices, termName } from "./topic-names";

const category = (id: string, name: string, parentId: string | null = null): Category => ({
  id,
  parentId,
  icon: null,
  color: null,
  translations: [{ locale: "en", name, slug: id.toLowerCase() }],
});

describe("the names of categories and tags", () => {
  it("show where a category stands, sorted by that", () => {
    const all = [category("B", "Asia", "A"), category("C", "News"), category("A", "Trips")];
    expect(categoryChoices(all, "en")).toEqual([
      { id: "C", name: "News" },
      { id: "A", name: "Trips" },
      { id: "B", name: "Trips / Asia" },
    ]);
  });

  it("fall back to the first language when there is none in this one", () => {
    expect(termName(category("A", "Trips"), "fa")).toBe("Trips");
  });
});
