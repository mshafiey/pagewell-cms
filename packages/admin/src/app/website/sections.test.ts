import type { BlockEnvelope, PageTranslation } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { dataChanges, hideChange, languagesWith, moveChange, sectionName } from "./sections";

const hero = (data: object) => ({ id: "S1", type: "hero", data }) as BlockEnvelope;
const pageWith = (en: object, fa: object) =>
  [
    { locale: "en", blocks: [hero(en)] },
    { locale: "fa", blocks: [hero(fa)] },
  ] as PageTranslation[];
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

describe("saving a section", () => {
  const en = { heading: "Welcome", mediaId: "M1" };

  it("changes words in one language only", () => {
    const page = pageWith(en, { heading: "خوش آمدید", mediaId: "M1" });
    const changes = dataChanges(at, page, "en", en, { ...en, heading: "Hello", subheading: "" });
    expect(changes).toEqual([
      { op: "set_section", ...at, locale: "en", path: "data", value: { heading: "Hello", mediaId: "M1" } },
    ]);
  });

  it("changes a photo in the languages that had the same one", () => {
    const typed = { ...en, mediaId: "M2" };
    const same = dataChanges(at, pageWith(en, { heading: "خوش آمدید", mediaId: "M1" }), "en", en, typed);
    expect(same[1]).toMatchObject({ locale: "fa", value: { heading: "خوش آمدید", mediaId: "M2" } });
    expect(dataChanges(at, pageWith(en, { mediaId: "M9" }), "en", en, typed)).toHaveLength(1);
  });

  it("takes a photo out in those languages too", () => {
    const changes = dataChanges(at, pageWith(en, en), "en", en, { heading: "Welcome" });
    expect(changes).toMatchObject([{ value: { heading: "Welcome" } }, { value: { heading: "Welcome" } }]);
    expect(changes[1]).not.toHaveProperty("value.mediaId");
  });

  it("sends nothing when nothing changed", () => {
    expect(dataChanges(at, pageWith(en, en), "en", en, { ...en, subheading: " " })).toEqual([]);
  });
});
