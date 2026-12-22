import type { BusinessProfile } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { draftGroups, profileGroups } from "./profile-parts";

const profile = (texts: BusinessProfile["texts"], documents: BusinessProfile["documents"] = []) => ({
  texts,
  documents,
});

describe("a business profile as plain lines", () => {
  it("shows the filled parts of each language, then the documents", () => {
    const shown = profileGroups(
      profile(
        [
          {
            locale: "en",
            about: "A small studio.\nBy the sea.",
            offers: [{ name: "Course", price: "20 €" }],
            places: [{ name: "Studio", address: "Harbour 1", hours: "Mon 7–18\nSat 8–18" }],
            tone: [],
          },
          { locale: "fa", tone: ["گرم", "کوتاه"] },
        ],
        [{ title: "Price list", text: "Cup 5 €" }],
      ),
    );
    expect(shown).toEqual([
      {
        locale: "en",
        parts: [
          { label: "About the business", lines: ["A small studio.", "By the sea."] },
          { label: "Offers", lines: ["Course · 20 €"] },
          { label: "Places", lines: ["Studio · Harbour 1", "Mon 7–18", "Sat 8–18"] },
        ],
      },
      { locale: "fa", parts: [{ label: "Tone of voice", lines: ["گرم", "کوتاه"] }] },
      { locale: null, parts: [{ label: "Price list", lines: ["Cup 5 €"] }] },
    ]);
  });

  it("is empty for an empty profile", () => {
    expect(profileGroups(profile([{ locale: "en" }]))).toEqual([]);
  });
});

describe("a draft next to the live profile", () => {
  it("marks each part as new, changed, the same or removed", () => {
    const live = profile([{ locale: "en", about: "Old words.", tone: ["warm"], goals: ["Grow"] }]);
    const draft = profile([{ locale: "en", about: "New words.", tone: ["warm"], say: ["fresh"] }]);
    const [english] = draftGroups(draft, live);
    expect(english?.parts.map((p) => [p.label, p.state])).toEqual([
      ["About the business", "changed"],
      ["Tone of voice", "same"],
      ["Words to use", "new"],
      ["Goals", "removed"],
    ]);
    expect(english?.parts[0]).toMatchObject({ lines: ["New words."], live: ["Old words."] });
  });

  it("shows a language or a document that would go away", () => {
    const live = profile([{ locale: "fa", about: "یک استودیو" }], [{ title: "Menu", text: "Tea" }]);
    const groups = draftGroups(profile([{ locale: "en", about: "A studio" }]), live);
    expect(groups.map((g) => [g.locale, g.parts[0]?.state])).toEqual([
      ["en", "new"],
      ["fa", "removed"],
      [null, "removed"],
    ]);
  });
});
