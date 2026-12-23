import { EMBED_REFUSED, type RichTextDoc, RichTextDocSchema } from "@pagewell/schemas";
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { SAMPLES } from "../../../../../samples/src/index";
import { EMBED_ASK, EMBED_PART, editorExtensions, PARTS } from "./rich-text-parts";
import { sanitizeDoc } from "./sanitize-doc";

// 15.5: opening and saving a post in the editor gives back the same JSON, parts included.

const roundTrip = (doc: RichTextDoc) => {
  const editor = new Editor({ extensions: editorExtensions(), content: doc });
  const out = sanitizeDoc(editor.getJSON());
  editor.destroy();
  return out;
};

const bodies = Object.values(SAMPLES).flatMap((s) =>
  s.posts.flatMap((p) => Object.entries(p.t).map(([l, t]) => [`${s.preset} ${p.key} ${l}`, t.body] as const)),
);
const PART_TYPES = ["callout", "pair", "product", "details", "codeBlock"];
const hasPart = (doc: RichTextDoc) =>
  PART_TYPES.some((type) => JSON.stringify(doc).includes(`"type":"${type}"`));

describe("post editor keeps every part (15.5)", () => {
  it("the samples have posts with parts", () => {
    expect(bodies.filter(([, b]) => hasPart(b)).length).toBeGreaterThan(3);
  });

  for (const [name, body] of bodies) {
    it(`open and save changes nothing: ${name}`, () => {
      expect(roundTrip(body)).toEqual(body);
    });
  }

  it("keeps images, embeds and tick-off steps", () => {
    const doc: RichTextDoc = {
      type: "doc",
      content: [
        { type: "image", attrs: { mediaId: "01HZZZZZZZZZZZZZZZZZZZZZ01", alt: "Cup" } },
        { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } },
        {
          type: "orderedList",
          attrs: { start: 3, checks: true },
          content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
        },
      ],
    };
    const out = roundTrip(doc);
    expect(out).toEqual(doc);
    expect(RichTextDocSchema.safeParse(out).success).toBe(true);
  });

  it("the player part asks once more when the link is from another site (24.18)", async () => {
    const part = PARTS.find((p) => p.label === EMBED_PART);
    const asked: string[] = [];
    const answers = ["https://example.com/x", "https://youtu.be/dQw4w9WgXcQ"];
    const ask = {
      photo: async () => undefined,
      text: (question: string) => {
        asked.push(question);
        return answers.shift() ?? null;
      },
    };
    expect(await part?.make(ask)).toEqual({
      type: "embed",
      attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" },
    });
    expect(asked).toEqual([EMBED_ASK, EMBED_REFUSED]);
    expect(await part?.make({ ...ask, text: () => null })).toBeNull();
  });
});
