import { LIST_TYPES, LIST_WORDS, LocaleSchema, listMainField } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import { languageLabel, siteLocales } from "../../shared/site-languages";
import {
  afterFor,
  ENTRY_FIELDS,
  type Entry,
  findEntries,
  hasWord,
  LIST_KINDS,
  maxLength,
  missingLanguages,
  word,
} from "./list-words";

const all = LocaleSchema.options;
beforeEach(() => siteLocales.set(all));
const [first, second] = [...all] as [(typeof all)[number], (typeof all)[number]];
const entry = (id: string, texts: object[]) => ({ id, texts }) as unknown as Entry;

describe("list words", () => {
  it("has a label for every type, and every form field exists on the server", () => {
    expect([...LIST_KINDS].sort()).toEqual([...LIST_TYPES].sort());
    for (const type of LIST_TYPES) {
      const { main, more } = ENTRY_FIELDS[type];
      expect(main[0].key, type).toBe(listMainField(type));
      for (const f of [...main, ...more]) {
        expect([...Object.keys(LIST_WORDS[type]), "group"], type).toContain(f.key);
      }
    }
    expect([maxLength("questions", "answer"), maxLength("prices", "group")]).toEqual([2000, 40]);
  });

  it("shows the main language, else another one, and names the languages that miss words", () => {
    siteLocales.set([first, second]);
    const e = entry("a", [{ locale: second, name: "Two", price: "2" }]);
    expect(word(e, "name")).toBe("Two");
    expect(missingLanguages("prices", e)).toBe(languageLabel(first));
    siteLocales.set([second]);
    expect(missingLanguages("prices", e)).toBe("");
  });

  it("searches in every language and works out the place after a move", () => {
    const list = ["a", "b", "c"].map((id) => entry(id, [{ locale: second, name: `Word ${id}` }]));
    expect(findEntries(list, " WORD b ").map((e) => e.id)).toEqual(["b"]);
    expect(findEntries(list, second)).toEqual([]);
    expect([
      afterFor(list, 1, -1),
      afterFor(list, 2, -1),
      afterFor(list, 0, 1),
      afterFor(list, 1, 1),
    ]).toEqual([null, "a", "b", "c"]);
  });

  it("needs a word in one language, not only spaces", () => {
    expect(hasWord({ [first]: { name: " " } }, "name")).toBe(false);
    expect(hasWord({ [first]: { name: "" }, [second]: { name: "x" } }, "name")).toBe(true);
  });
});
