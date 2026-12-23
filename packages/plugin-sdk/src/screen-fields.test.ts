import { PhotoIdSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { faq } from "./faq-example.test-utils.js";
import { screenFields } from "./screen-fields.js";
import { aiAs, personAs, testPlugin } from "./testing.js";

describe("screenFields", () => {
  it("makes text, a text box, a number, a checkbox and a choice from a Zod object", () => {
    const fields = z.strictObject({
      title: z.string().max(120),
      body: z.string().max(5000).meta({ title: "Story" }),
      readMinutes: z.number().int().optional(),
      featured: z.boolean(),
      section: z.enum(["Local", "World"]).describe("Section"),
    });
    expect(screenFields(fields, { title: "Headline" })).toEqual([
      { key: "title", label: "Headline", kind: "text", maxLength: 120 },
      { key: "body", label: "Story", kind: "textarea", maxLength: 5000 },
      { key: "readMinutes", label: "Read minutes", kind: "number" },
      { key: "featured", label: "Featured", kind: "checkbox" },
      { key: "section", label: "Section", kind: "choice", choices: ["Local", "World"] },
    ]);
  });

  it("makes a photo from a PhotoIdSchema, also in a group, and keeps a plain id a text", () => {
    const fields = z.strictObject({
      cover: PhotoIdSchema.optional().meta({ title: "Cover photo" }),
      artistId: z.string().regex(/^[0-9A-Z]{26}$/),
      back: z.strictObject({ photo: PhotoIdSchema, caption: z.string().max(80) }).optional(),
    });
    expect(screenFields(fields)).toEqual([
      { key: "cover", label: "Cover photo", kind: "photo" },
      { key: "artistId", label: "Artist id", kind: "text" },
      {
        key: "back",
        label: "Back",
        kind: "group",
        fields: [
          { key: "photo", label: "Photo", kind: "photo" },
          { key: "caption", label: "Caption", kind: "text", maxLength: 80 },
        ],
      },
    ]);
  });

  it("refuses a list of photos", () => {
    expect(() => screenFields(z.strictObject({ photos: z.array(PhotoIdSchema) }))).toThrow(/"photos"/);
  });

  it("makes a list of text, a list of choices and a group from lists and an object", () => {
    const fields = z.strictObject({
      currencies: z
        .array(z.string().regex(/^[A-Z]{3}$/))
        .min(1)
        .max(5)
        .default(["EUR"]),
      days: z.array(z.enum(["Mon", "Tue"])),
      account: z
        .strictObject({
          holder: z.string().max(70).describe("Account holder"),
          code: z.string().transform((s) => s.toUpperCase()),
        })
        .optional(),
    });
    expect(screenFields(fields)).toEqual([
      { key: "currencies", label: "Currencies", kind: "list", item: "text", maxItems: 5 },
      { key: "days", label: "Days", kind: "list", item: "choice", choices: ["Mon", "Tue"] },
      {
        key: "account",
        label: "Account",
        kind: "group",
        fields: [
          { key: "holder", label: "Account holder", kind: "text", maxLength: 70 },
          { key: "code", label: "Code", kind: "text" },
        ],
      },
    ]);
  });

  it("refuses lists of objects, objects in objects and schemas that are not objects", () => {
    expect(() => screenFields(z.strictObject({ rows: z.array(z.object({ a: z.string() })) }))).toThrow(
      /cannot draw the field "rows"/,
    );
    expect(() =>
      screenFields(z.strictObject({ outer: z.object({ inner: z.object({ a: z.string() }) }) })),
    ).toThrow(/cannot draw the field "outer.inner"/);
    expect(() => screenFields(z.strictObject({ flags: z.array(z.boolean()) }))).toThrow(/"flags"/);
    expect(() => screenFields(z.string())).toThrow(/Zod object/);
  });
});

describe("the example plugin's screen", () => {
  it("is drawn from the content type's schema and saves drafts a person publishes", async () => {
    const t = await testPlugin(faq);
    await t.turnOn();
    expect(t.plugin.screens.map((s) => s.fields.map((f) => `${f.key}:${f.kind}`))).toEqual([
      ["question:text", "answer:textarea", "topic:choice"],
    ]);
    const editor = personAs("editor");
    const body = { locale: "en", slug: "delivery", data: { question: "Do you deliver?", answer: "Yes." } };
    const made = (await t.admin("POST", "/screens/questions/items", { actor: editor, body })) as {
      id: string;
    };
    const path = `/screens/questions/items/${made.id}/publish`;
    await expect(t.admin("POST", path, { actor: aiAs("owner") })).rejects.toMatchObject({
      code: "forbidden",
    });
    await t.admin("POST", path, { actor: editor });
    expect(await t.visit("/questions", { locale: "en" })).toEqual({
      items: [{ slug: "delivery", question: "Do you deliver?", answer: "Yes." }],
    });
  });
});
