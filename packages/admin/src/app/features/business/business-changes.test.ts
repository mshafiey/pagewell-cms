import { describe, expect, it } from "vitest";
import { draftChanges } from "./business-changes";
import { isEmptyProfile } from "./business-parts";

const live = {
  texts: [{ locale: "en" as const, about: "A café.", places: [{ name: "Café", hours: "Mon–Sun 8–18" }] }],
  documents: [{ title: "Menu", text: "Coffee" }],
};

describe("draftChanges", () => {
  it("lists new and changed parts with the old text, and new documents; unchanged parts are left out", () => {
    const draft = {
      texts: [
        {
          locale: "en" as const,
          about: "A café.",
          tone: ["warm", "short"],
          places: [{ name: "Café", hours: "Mon–Fri 7–18\nSat 8–18" }],
        },
      ],
      documents: [
        { title: "Menu", text: "Coffee" },
        { title: "Allergies", text: "Nuts" },
      ],
    };
    expect(draftChanges(live, draft, "en")).toEqual([
      {
        label: "Places and hours",
        kind: "changed",
        before: ["Café · Mon–Sun 8–18"],
        after: ["Café · Mon–Fri 7–18 · Sat 8–18"],
      },
      { label: "How you sound", kind: "new", before: [], after: ["warm", "short"] },
      { label: "Document: Allergies", kind: "new", before: [], after: ["4 characters"] },
    ]);
  });

  it("reads the chosen language only (Farsi)", () => {
    const draft = { texts: [...live.texts, { locale: "fa" as const, about: "کافه‌ای کوچک" }], documents: [] };
    expect(draftChanges(live, draft, "fa")).toEqual([
      { label: "About", kind: "new", before: [], after: ["کافه‌ای کوچک"] },
    ]);
  });
});

describe("isEmptyProfile", () => {
  it("is true for no texts, or texts with nothing filled", () => {
    expect(isEmptyProfile({ texts: [], documents: [] })).toBe(true);
    expect(isEmptyProfile({ texts: [{ locale: "en", about: "" }], documents: [] })).toBe(true);
    expect(isEmptyProfile(live)).toBe(false);
  });
});
