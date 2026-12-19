import { describe, expect, it } from "vitest";
import { type Locale, LocaleSchema } from "./common.js";
import { ListSchema, listMainField, listNameIn } from "./list.js";

const [MAIN, OTHER] = LocaleSchema.options as unknown as [Locale, Locale];

describe("listNameIn", () => {
  it("the own name, else the main language's", () => {
    const texts = [
      { locale: MAIN, name: "Prices" },
      { locale: OTHER, name: "" },
    ];
    expect(listNameIn(texts, OTHER, MAIN)).toBe("Prices");
    expect(listNameIn([...texts.slice(0, 1), { locale: OTHER, name: "قیمت‌ها" }], OTHER, MAIN)).toBe("قیمت‌ها");
  });

  it("any written name when the main language has none; empty only when none has one", () => {
    const texts = [
      { locale: MAIN, name: "", text: "Short" },
      { locale: OTHER, name: "قیمت‌ها" },
    ];
    expect(listNameIn(texts, MAIN, MAIN)).toBe("قیمت‌ها");
    expect(listNameIn([{ locale: MAIN, name: "" }], OTHER, MAIN)).toBe("");
  });
});

describe("ListSchema", () => {
  const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
  const entry = (id: string, question: string) => ({ id, texts: [{ locale: MAIN, question }] });
  const questions = (entries: unknown[], name = "FAQ") => ({
    type: "questions",
    texts: [{ locale: MAIN, name }],
    entries,
  });

  it("accepts a named list whose entries have their main field", () => {
    expect(ListSchema.safeParse(questions([entry(ID, "Open on Sunday?")])).success).toBe(true);
  });

  it("needs a name in one language and the main field of each entry", () => {
    expect(ListSchema.safeParse(questions([], "")).success).toBe(false);
    expect(ListSchema.safeParse(questions([entry(ID, "")])).success).toBe(false);
  });

  it("refuses a duplicate entry id and a field of another list type", () => {
    expect(ListSchema.safeParse(questions([entry(ID, "A"), entry(ID, "B")])).success).toBe(false);
    const wrong = { id: ID, texts: [{ locale: MAIN, question: "A", price: "5" }] };
    expect(ListSchema.safeParse(questions([wrong])).success).toBe(false);
  });

  it("names the main field of each type", () => {
    expect(listMainField("questions")).toBe("question");
    expect(listMainField("hours")).toBe("days");
  });
});
