import { describe, expect, it } from "vitest";
import { changedKeys, clean, type DataField, pathLabel } from "./data-fields";

const fields: DataField[] = [
  { key: "goals", label: "Goals", kind: "lines" },
  {
    key: "offers",
    label: "Offers",
    kind: "entries",
    one: "Offer",
    fields: [{ key: "name", label: "Name", kind: "text", max: 9 }],
  },
  {
    key: "cta",
    label: "Button",
    kind: "group",
    fields: [{ key: "href", label: "Link", kind: "text", max: 9 }],
  },
];

describe("the data of a form", () => {
  it("is saved without the empty texts, lines and entries", () => {
    const typed = { about: "  A studio ", note: " ", goals: ["", "Sell", ""], offers: [{ name: "" }, {}] };
    expect(clean(typed)).toEqual({ about: "A studio", goals: ["Sell"] });
  });

  it("keeps numbers and switches as they are", () => {
    expect(clean({ count: 0, on: false })).toEqual({ count: 0, on: false });
  });

  it("keeps the spaces inside a rich text, and drops an object with only empty texts", () => {
    const body = { type: "doc", content: [{ type: "text", text: "Read " }] };
    expect(clean({ body, cta: { label: "", href: " " } })).toEqual({ body });
  });

  it("counts an empty input next to a missing value as no change", () => {
    expect(changedKeys({ goals: ["Sell"] }, { goals: ["Sell", ""], about: "" })).toEqual([]);
    expect(changedKeys({ goals: ["Sell"] }, { about: "New" })).toEqual(["goals", "about"]);
  });
});

describe("the place of a problem", () => {
  it("is named in the words of the form", () => {
    expect(pathLabel(fields, ["offers", "1", "name"])).toBe("Offer 2, Name");
    expect(pathLabel(fields, ["cta", "href"])).toBe("Button, Link");
    expect(pathLabel(fields, ["goals", "0"])).toBe("Goals, line 1");
    expect(pathLabel(fields, ["offers"])).toBe("Offers");
    expect(pathLabel(fields, ["other"])).toBe("");
  });
});
