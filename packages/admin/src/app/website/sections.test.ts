import type { BlockEnvelope, PageTranslation } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { hideChange, languagesWith, moveChange, sectionName } from "./sections";

const hero = (data: object) => ({ id: "S1", type: "hero", data }) as BlockEnvelope;
const at = { page: "P", section: "S1" };
const list = ["A", "B", "C"].map((id) => ({ ...hero({}), id }));

describe("a section in words", () => {
  it("is its kind and its heading", () => {
    expect(sectionName(hero({ heading: "Welcome" }))).toBe("Hero: Welcome");
    expect(sectionName({ id: "S", type: "list-prices", data: {} })).toBe("List prices");
  });
});

describe("moving and hiding a section", () => {
  it("names the section it comes after, or none for the first place", () => {
    expect(moveChange("P", list, 1, 0)).toMatchObject({ section: "B", after: null });
    expect(moveChange("P", list, 0, 1)).toMatchObject({ section: "A", after: "B" });
    expect(moveChange("P", list, 2, 1)).toMatchObject({ section: "C", after: "A" });
  });

  it("takes the mark away to show it again", () => {
    expect(hideChange(at, true)).toMatchObject({ path: "hidden", value: true });
    expect(hideChange(at, false)).not.toHaveProperty("value");
  });
});

describe("the languages a change reaches", () => {
  const page = [
    { locale: "en", blocks: list },
    { locale: "fa", blocks: list.slice(0, 2) },
  ] as PageTranslation[];

  it("are those that have the section", () => {
    expect(languagesWith(page, ["A"])).toEqual(["en", "fa"]);
    expect(languagesWith(page, ["C"])).toEqual(["en"]);
  });

  it("are those that have both sections of a move", () => {
    expect(languagesWith(page, ["A", "C"])).toEqual(["en"]);
  });
});
