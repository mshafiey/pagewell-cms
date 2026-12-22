import { describe, expect, it } from "vitest";
import type { DataField } from "./data-fields";
import { clashLine, onTopOf } from "./on-top-of";

const [a, b, c, d] = ["A", "B", "C", "D"].map((title) => ({ title, body: `About ${title}` }));
const cards = (...list: unknown[]) => ({ cards: list });
const before = { heading: "Hi", cta: { label: "Write", href: "/en" }, ...cards(a, b, c) };
const mine = (part: object) => ({ ...before, ...part });

describe("two people changed the same data", () => {
  it("keeps what only one side changed, and an input the newer side emptied", () => {
    const { heading: _, ...newer } = mine({ note: "New" });
    expect(onTopOf(newer, before, mine({ sub: "Mine" }))).toEqual({
      data: { ...newer, sub: "Mine" },
      both: [],
    });
  });

  it("merges a group input by input", () => {
    const newer = mine({ cta: { label: "Write", href: "/en/contact" } });
    const { data, both } = onTopOf(newer, before, mine({ cta: { label: "Call", href: "/en" } }));
    expect(data.cta).toEqual({ label: "Call", href: "/en/contact" });
    expect(both).toEqual([]);
  });

  it("names a group the newer side removed", () => {
    const { cta: _, ...newer } = before;
    const { data, both } = onTopOf(newer, before, mine({ cta: { label: "Call", href: "/en" } }));
    expect(data.cta).toEqual({ label: "Call", href: "/en" });
    expect(both).toEqual([{ path: ["cta"], theirs: undefined, mine: data.cta }]);
  });

  const merged = (theirs: unknown[], typed: unknown[]) => {
    const { data, both } = onTopOf(mine(cards(...theirs)), before, mine(cards(...typed)));
    return { cards: data.cards, both };
  };
  const [fixedA, fixedB, fixedC] = [a, b, c].map((card) => ({ ...card, title: `${card.title} fixed` }));
  const e = { title: "E" };

  it("takes each entry from the side that changed it, and keeps the entries both sides added", () => {
    const cases = [
      { theirs: [a, b, c, d], typed: [fixedA, b, c], all: [fixedA, b, c, d] },
      { theirs: [a, fixedB, c, d], typed: [fixedA, b, c, d, e], all: [fixedA, fixedB, c, d, e] },
      { theirs: [a, c], typed: [fixedA, b, c], all: [fixedA, c] },
      { theirs: [a, d, b, c], typed: [fixedA, b, c, e], all: [fixedA, d, b, c, e] },
      { theirs: [a, b, c, d], typed: [a, c], all: [a, c, d] },
    ];
    for (const { theirs, typed, all } of cases)
      expect(merged(theirs, typed)).toEqual({ cards: all, both: [] });
  });

  it("names the whole list when both sides changed the same place, and never mixes entries", () => {
    const cases = [
      { theirs: [a, { ...b, body: "Newer" }, c], typed: [a, fixedB, c] },
      { theirs: [b, c], typed: [fixedA, b, c] },
      { theirs: [c, a, b], typed: [fixedA, b, c] },
      { theirs: [d, a, b, c], typed: [fixedA, b, c] },
      // The newer side removed the first entry, reworded the others and added one.
      { theirs: [fixedB, fixedC, d], typed: [fixedA, b, c] },
      // This person removed the last entry and added one, while the newer side reworded the old one.
      { theirs: [a, b, fixedC], typed: [a, b, e] },
    ];
    for (const { theirs, typed } of cases)
      expect(merged(theirs, typed)).toEqual({
        cards: typed,
        both: [{ path: ["cards"], theirs, mine: typed }],
      });
  });

  it("does not mix two rich texts", () => {
    const doc = (text: string) => ({ body: { type: "doc", content: [{ type: "text", text }] } });
    const { data, both } = onTopOf(doc("Theirs"), doc("Old"), doc("Mine"));
    expect(data).toEqual(doc("Mine"));
    expect(both).toEqual([{ path: ["body"], theirs: doc("Theirs").body, mine: doc("Mine").body }]);
  });
});

describe("a part both sides changed, in words", () => {
  const card: DataField[] = [
    { key: "title", label: "Title", kind: "text" },
    { key: "mediaId", label: "Photo", kind: "photo" },
    { key: "big", label: "Big", kind: "check" },
  ];
  const fields: DataField[] = [
    { key: "cards", label: "Cards", kind: "entries", one: "Card", fields: card },
    { key: "body", label: "Body", kind: "rich" },
    { key: "side", label: "Side", kind: "choice", choices: ["end"], names: { end: "After the text" } },
    { key: "goals", label: "Goals", kind: "lines" },
  ];
  const line = (path: string[], theirs: unknown, mine?: unknown) =>
    clashLine(fields, { path, theirs, mine }).replace(/[\u2068\u2069]/g, "");
  const text = (words: string, ...marks: object[]) => ({ type: "text", text: words, marks });
  const doc = (...content: object[]) => ({ type: "doc", content });
  const paragraph = (...content: object[]) => ({ type: "paragraph", content });

  it("says what the newer one has", () => {
    expect(line(["cards", "1", "title"], "Prices")).toBe("Card 2, Title: the newer one is “Prices”.");
    expect(line(["cards", "0", "title"], undefined)).toBe("Card 1, Title: the newer one is empty.");
    expect(line(["cards", "1"], { title: "Prices", big: true })).toBe(
      "Card 2: the newer one is “Prices, on”.",
    );
    expect(line(["cards", "0", "mediaId"], "01J", "01K")).toBe(
      "Card 1, Photo: the newer one is another photo.",
    );
    expect(line(["cards", "0"], { mediaId: "01J" }, {})).toBe("Card 1: the newer one is “a photo”.");
    expect(line(["cards"], [{ title: "A", big: true }, { title: "B" }])).toContain("“A, on; B”");
    expect(line(["cards"], [{ title: "A" }, { listId: "01J" }])).toContain("“A; Card 2”");
    expect(line(["side"], "end")).toContain("“After the text”");
    expect(line(["goals"], ["Sell", "Teach"])).toContain("“Sell, Teach”");
  });

  it("names what a rich text has besides words", () => {
    const words = paragraph(text("Old "), text("t", { type: "bold" }), text("own"));
    expect(line(["body"], doc(words, paragraph(text("New"))))).toContain("“Old town New”");
    const image = { type: "image", attrs: { mediaId: "01J" } };
    expect(line(["body"], doc(image))).toContain("“a photo”");
    const embed = { type: "embed", attrs: { provider: "youtube", embedId: "x" } };
    expect(line(["body"], doc(words, embed, { type: "horizontalRule" }))).toContain(
      "“Old town a player a line”",
    );
    const product = { type: "product", attrs: { title: "Cup", price: "5", mediaId: "01J" } };
    expect(line(["body"], doc(product))).toContain("“Cup 5 a photo”");
    expect(line(["body"], doc(paragraph()))).toBe("Body: the newer one is empty.");
  });

  it("says so when only links, photos or the layout differ", () => {
    const link = { type: "link", attrs: { href: "/en" } };
    const other = "the newer one has the same words, but a photo, a link or the layout is different.";
    expect(
      line(["body"], doc(paragraph(text("Old"), text("town", link))), doc(paragraph(text("Oldtown")))),
    ).toBe(`Body: ${other}`);
    expect(line(["cards"], [{ title: "A", mediaId: "01J" }], [{ title: "A", mediaId: "01K" }])).toBe(
      `Cards: ${other}`,
    );
  });
});
