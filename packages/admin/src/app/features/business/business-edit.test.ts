import { describe, expect, it } from "vitest";
import { fromFormValue, toFormValue, withPart } from "./business-edit";
import { PARTS } from "./business-parts";

const part = (key: string) => PARTS.find((p) => p.key === key) ?? PARTS[0]!;

describe("business edit form", () => {
  it("round-trips offers and places (hours keep their line breaks)", () => {
    const offers = [
      { name: "Coffee", price: "€2.40" },
      { name: "Beans", note: "Tuesday" },
    ];
    const text = toFormValue({ locale: "en", offers }, part("offers"));
    expect(text).toBe("Coffee | €2.40 | \nBeans |  | Tuesday");
    expect(fromFormValue(part("offers"), text)).toEqual([
      { name: "Coffee", price: "€2.40", note: undefined },
      { name: "Beans", price: undefined, note: "Tuesday" },
    ]);
    const places = [{ name: "Café", hours: "Mon–Fri 7–18\nSat 8–18" }];
    const back = fromFormValue(part("places"), toFormValue({ locale: "en", places }, part("places")));
    expect(back).toEqual([{ name: "Café", address: undefined, hours: "Mon–Fri 7–18\nSat 8–18" }]);
  });

  it("replaces one part of one language and drops an emptied part (Farsi kept)", () => {
    const p = {
      texts: [
        { locale: "en" as const, about: "Old", tone: ["warm"] },
        { locale: "fa" as const, about: "کافه" },
      ],
      documents: [],
    };
    const next = withPart(p, "en", part("tone"), "  ");
    expect(next.texts).toEqual([
      { locale: "en", about: "Old" },
      { locale: "fa", about: "کافه" },
    ]);
    expect(withPart(p, "fa", part("goals"), "فروش بیشتر\n").texts[1]).toEqual({
      locale: "fa",
      about: "کافه",
      goals: ["فروش بیشتر"],
    });
  });
});
