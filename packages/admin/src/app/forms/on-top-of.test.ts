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
    expect(both).toEqual([{ path: ["cta"], theirs: undefined }]);
  });

  it("merges a list by place, and keeps the entries both sides added", () => {
    const fixed = { ...a, title: "A fixed" };
    const newBody = { ...a, body: "Newer" };
    expect(onTopOf(mine(cards(a, b, c, d)), before, mine(cards(fixed, b, c)))).toMatchObject({
      data: cards(fixed, b, c, d),
      both: [],
    });
    const e = { title: "E" };
    expect(onTopOf(mine(cards(newBody, b, c, d)), before, mine(cards(fixed, b, c, d, e)))).toMatchObject({
      data: cards({ title: "A fixed", body: "Newer" }, b, c, d, e),
      both: [],
    });
  });

  it("names the one input of an entry that both sides changed", () => {
    const newer = mine(cards(a, { ...b, title: "Theirs" }, c));
    const { data, both } = onTopOf(newer, before, mine(cards(a, { ...b, title: "Mine" }, c)));
    expect(data).toMatchObject(cards(a, { ...b, title: "Mine" }, c));
    expect(both).toEqual([{ path: ["cards", "1", "title"], theirs: "Theirs" }]);
  });

  it("names the whole list when an entry was removed or moved, and never mixes entries", () => {
    const fixed = { ...a, title: "A fixed" };
    const cases = [
      { theirs: [b, c], typed: [fixed, b, c] },
      { theirs: [c, a, b], typed: [fixed, b, c] },
      { theirs: [d, a, b, c], typed: [fixed, b, c] },
      { theirs: [b, c, d], typed: [fixed, b, c] },
      { theirs: [a, b, c, d], typed: [a, c] },
    ];
    for (const { theirs, typed } of cases) {
      expect(onTopOf(mine(cards(...theirs)), before, mine(cards(...typed)))).toMatchObject({
        data: cards(...typed),
        both: [{ path: ["cards"], theirs }],
      });
    }
  });

  it("does not mix two rich texts", () => {
    const doc = (text: string) => ({ body: { type: "doc", content: [{ type: "text", text }] } });
    const { data, both } = onTopOf(doc("Theirs"), doc("Old"), doc("Mine"));
    expect(data).toEqual(doc("Mine"));
    expect(both).toEqual([{ path: ["body"], theirs: doc("Theirs").body }]);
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
  const line = (path: string[], theirs: unknown) =>
    clashLine(fields, { path, theirs }).replace(/[\u2068\u2069]/g, "");

  it("says what the newer one has", () => {
    expect(line(["cards", "1", "title"], "Prices")).toBe("Card 2, Title: the newer one is “Prices”.");
    expect(line(["cards", "0", "title"], undefined)).toBe("Card 1, Title: the newer one is empty.");
    expect(line(["cards", "0", "mediaId"], "01J")).toBe("Card 1, Photo: the newer one is “another photo”.");
    expect(line(["cards"], [{ title: "A", big: true }, { title: "B" }])).toContain("“A, on; B”");
    const words = [{ type: "paragraph", content: [{ type: "text", text: "Old town" }] }];
    expect(line(["body"], { type: "doc", content: words })).toContain("“Old town”");
    expect(line(["side"], "end")).toContain("“After the text”");
    expect(line(["goals"], ["Sell", "Teach"])).toContain("“Sell, Teach”");
  });
});
