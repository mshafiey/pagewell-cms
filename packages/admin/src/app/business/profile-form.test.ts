import {
  BusinessDocumentSchema,
  BusinessOfferSchema,
  BusinessPlaceSchema,
  type BusinessProfile,
  BusinessProfileSchema,
  BusinessTextSchema,
} from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { DataField } from "../forms/data-fields";
import {
  DOCUMENT_FIELDS,
  draftBody,
  goneDocuments,
  hasChanges,
  liveBody,
  problemPlace,
  profileClashLine,
  profileForm,
  profileOnTopOf,
  TEXT_FIELDS,
} from "./profile-form";

const profile: BusinessProfile = {
  texts: [
    { locale: "en", about: "A small studio.", goals: ["Sell"], offers: [{ name: "Course" }] },
    { locale: "fa", about: "یک استودیو" },
  ],
  documents: [{ title: "Prices", text: "Cup 5" }],
};
const before = profileForm(profile, ["en", "fa"]);
const withEn = (part: object) => ({ ...before, en: { ...before.en, ...part } });
const fieldsOf = (key: string) => {
  const field = [...TEXT_FIELDS, ...DOCUMENT_FIELDS].find((f) => f.key === key);
  return field?.kind === "entries" ? field.fields : [];
};

describe("the inputs of the profile", () => {
  it("are every field of the schemas", () => {
    const keys = (fields: readonly DataField[]) => fields.map((f) => f.key).sort();
    const { locale: _, ...text } = BusinessTextSchema.shape;
    expect(keys(TEXT_FIELDS)).toEqual(Object.keys(text).sort());
    expect(keys(fieldsOf("offers"))).toEqual(Object.keys(BusinessOfferSchema.shape).sort());
    expect(keys(fieldsOf("places"))).toEqual(Object.keys(BusinessPlaceSchema.shape).sort());
    expect(keys(fieldsOf("documents"))).toEqual(Object.keys(BusinessDocumentSchema.shape).sort());
  });

  it("take as many characters as the schemas allow", () => {
    const checks: [readonly DataField[], Record<string, { safeParse(v: unknown): { success: boolean } }>][] =
      [
        [TEXT_FIELDS, BusinessTextSchema.shape],
        [fieldsOf("offers"), BusinessOfferSchema.shape],
        [fieldsOf("places"), BusinessPlaceSchema.shape],
        [fieldsOf("documents"), BusinessDocumentSchema.shape],
      ];
    for (const [fields, shape] of checks) {
      for (const f of fields) {
        if (!("max" in f)) continue;
        expect(shape[f.key]?.safeParse("x".repeat(f.max)).success, f.key).toBe(true);
        expect(shape[f.key]?.safeParse("x".repeat(f.max + 1)).success, f.key).toBe(false);
        expect(shape[f.key]?.safeParse("a\nb").success, f.key).toBe(f.kind === "area");
      }
    }
  });
});

describe("saving the live profile", () => {
  it("sends the whole profile, without empty inputs and languages", () => {
    const body = liveBody({ ...withEn({ goals: ["Sell", ""], offers: [{ name: "" }] }), fa: { about: " " } });
    expect(BusinessProfileSchema.parse(body)).toEqual({
      texts: [{ locale: "en", about: "A small studio.", goals: ["Sell"] }],
      documents: profile.documents,
    });
  });

  it("has nothing to save after an empty line", () => {
    expect(hasChanges(before, withEn({ goals: ["Sell", ""] }))).toBe(false);
    expect(hasChanges(before, withEn({ goals: ["Teach"] }))).toBe(true);
  });
});

describe("saving a draft", () => {
  it("sends only what changed, and an emptied part as empty", () => {
    const form = withEn({ about: "", offers: [], tone: ["warm"] });
    expect(draftBody(before, form)).toEqual({
      texts: [{ locale: "en", about: "", offers: [], tone: ["warm"] }],
      documents: [],
    });
  });

  it("sends a changed document, and names one that the server would keep", () => {
    const changed = { ...before, documents: { documents: [{ title: "Prices", text: "Cup 6" }] } };
    expect(draftBody(before, changed).documents).toEqual([{ title: "Prices", text: "Cup 6" }]);
    expect(goneDocuments(before, changed)).toEqual([]);
    expect(goneDocuments(before, { ...before, documents: {} })).toEqual(["Prices"]);
  });
});

describe("a profile that changed meanwhile", () => {
  it("keeps the newer words and puts this person's on top", () => {
    const newer = profileForm(
      { ...profile, texts: [{ locale: "en", about: "From the AI.", goals: ["Teach"] }] },
      ["en", "fa"],
    );
    const { form, both } = profileOnTopOf(newer, before, withEn({ about: "By hand.", tone: ["warm"] }));
    expect(form.en).toEqual({ about: "By hand.", goals: ["Teach"], tone: ["warm"] });
    expect(both).toEqual([{ group: "en", path: ["about"], theirs: "From the AI.", mine: "By hand." }]);
  });

  it("does not name a part that both sides changed to the same words", () => {
    const newer = profileForm({ ...profile, texts: [{ locale: "en", about: "By hand." }] }, ["en"]);
    expect(profileOnTopOf(newer, before, withEn({ about: "By hand." })).both).toEqual([]);
  });

  it("keeps an offer that was added while this person changed another", () => {
    const course = { name: "Course", price: "90" };
    const newer = withEn({ offers: [{ name: "Course" }, { name: "Workshop" }] });
    const { form, both } = profileOnTopOf(newer, before, withEn({ offers: [course] }));
    expect(form.en?.offers).toEqual([course, { name: "Workshop" }]);
    expect(both).toEqual([]);
  });

  it("says what the newer profile has, and in which language", () => {
    const clash = { group: "fa", path: ["offers", "0", "name"], theirs: "Course", mine: "" };
    expect(profileClashLine(clash, (l) => l.toUpperCase())).toMatch(/^FA: Offer 1, Name: .*Course/);
    const gone = { group: "documents", path: ["documents", "0"], theirs: undefined, mine: {} };
    expect(profileClashLine(gone, String)).toBe("Document 1: the newer one is empty.");
  });

  const merged = (newer: object[], mine: object[], old: object[] = profile.documents) => {
    const docs = (documents: object[]) => ({ ...before, documents: { documents } });
    const { form, both } = profileOnTopOf(docs(newer), docs(old), docs(mine));
    return { form, documents: form.documents?.documents, both };
  };
  const prices = { title: "Prices", text: "Cup 5" };
  const myPrices = { title: "Prices", text: "Cup 6" };
  const hours = { title: "Hours", text: "Mon 9" };

  it("keeps a document that was added while this person changed another", () => {
    const { form, documents, both } = merged([prices, hours], [myPrices]);
    expect(documents).toEqual([myPrices, hours]);
    expect(both).toEqual([]);
    const newer = { ...before, documents: { documents: [prices, hours] } };
    expect(goneDocuments(newer, form)).toEqual([]);
    expect(draftBody(newer, form).documents).toEqual([myPrices]);
  });

  it("keeps the documents this person added, renamed or removed that way", () => {
    expect(merged([prices, hours], [prices, { title: "Team" }]).documents).toEqual([
      prices,
      hours,
      { title: "Team" },
    ]);
    const renamed = { ...prices, title: "Price list" };
    expect(merged([prices, hours], [renamed]).documents).toEqual([hours, renamed]);
    expect(merged([prices, hours], [])).toMatchObject({ documents: [hours], both: [] });
  });

  it("names the documents only when both sides changed the same one", () => {
    const theirs = { ...prices, text: "Cup 7" };
    const group = "documents";
    const { documents, both } = merged([hours, theirs], [myPrices]);
    expect(documents).toEqual([hours, myPrices]);
    expect(both).toEqual([{ group, path: ["documents", "1"], theirs, mine: myPrices }]);
    expect(both.map((clash) => profileClashLine(clash, String))).toEqual([
      "Document 2: the newer one is “\u2068Prices, Cup 7\u2069”.",
    ]);
    expect(merged([theirs], [])).toMatchObject({
      documents: [],
      both: [{ group, path: ["documents"], theirs: [theirs] }],
    });
    expect(merged([], [myPrices])).toMatchObject({
      documents: [myPrices],
      both: [{ group, path: ["documents", "0"], theirs: undefined }],
    });
    expect(merged([], [prices])).toMatchObject({ documents: [], both: [] });
  });
});

describe("the place of a problem", () => {
  it("names the entry, the input and the language", () => {
    expect(problemPlace("part.texts.0.offers.0.name", profile, (l) => l.toUpperCase())).toBe(
      "Offer 1, Name (EN)",
    );
    expect(problemPlace("documents.0.text", profile, String)).toBe("Document 1, Text");
    expect(problemPlace("documents", profile, String)).toBe("Documents");
  });
});
