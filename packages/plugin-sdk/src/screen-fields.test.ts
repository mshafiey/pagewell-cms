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

  it("refuses nested objects, lists and schemas that are not objects", () => {
    expect(() => screenFields(z.strictObject({ tags: z.array(z.string()) }))).toThrow(
      /cannot draw the field "tags"/,
    );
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
