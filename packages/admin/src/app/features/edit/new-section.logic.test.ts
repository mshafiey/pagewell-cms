import { BlockSchema, LocaleSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { STARTER_WORDS as UI } from "../pages/starter-words";
import { findKinds, newListTexts, newSection, sectionGroups } from "./new-section.logic";

describe("new sections (31.12)", () => {
  const groups = sectionGroups();

  it("offers the kinds in groups, list sections marked with their list", () => {
    const names = groups.map((g) => g.name);
    expect(names[0]).toBe("Basics");
    const lists = groups.find((g) => g.name === "From your lists")?.kinds ?? [];
    expect(lists.find((k) => k.type === "list-prices")).toMatchObject({ name: "Price list", list: "prices" });
    expect(groups.flatMap((g) => g.kinds).some((k) => k.type === "team")).toBe(false);
  });

  it("offers Cards once: Services drew the same cards (31.21), stored ones still show", () => {
    const types = groups.flatMap((g) => g.kinds).map((k) => k.type);
    expect(types).toContain("cards");
    expect(types).not.toContain("services");
  });

  it("finds kinds by their name", () => {
    const found = findKinds(groups, "price");
    expect(found.flatMap((g) => g.kinds).map((k) => k.type)).toContain("list-prices");
    expect(findKinds(groups, "zzz")).toEqual([]);
  });

  it("starts every offered kind with words in each language, and it would be saved", () => {
    const locales = LocaleSchema.options;
    for (const kind of groups.flatMap((g) => g.kinds)) {
      const made = newSection(
        "01JC00000000000000000E7001",
        kind.type,
        locales,
        kind.list && "01JC00000000000000000E7002",
      );
      for (const l of locales) {
        const block = { id: made.id, type: made.type, data: made.data[l] };
        expect(BlockSchema.safeParse(block).success, `${kind.type} ${l}`).toBe(true);
      }
    }
    const hero = newSection("01JC00000000000000000E7001", "hero", locales);
    expect(hero.data.fa).toMatchObject({ heading: UI.fa.starter });
    const text = newSection("01JC00000000000000000E7001", "text-image", locales);
    expect(JSON.stringify(text.data.fa)).toContain(`"text":"${UI.fa.starter}"`);
  });

  it("a new list gets a name no list has yet, in every language", () => {
    const locales = LocaleSchema.options;
    expect(newListTexts("prices", locales, [])).toMatchObject({ fa: { name: UI.fa.newList.prices } });
    const named = (n: string) => ({
      texts: locales.map((locale) => ({ locale, name: `${UI[locale].newList.prices}${n}` })),
    });
    const next = newListTexts("prices", locales, [named(""), named(" 2")]);
    for (const l of locales) expect(next[l]?.name).toBe(`${UI[l].newList.prices} 3`);
  });
});
