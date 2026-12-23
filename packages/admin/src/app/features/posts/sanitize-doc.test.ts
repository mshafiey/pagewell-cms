import { RichTextDocSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { sanitizeDoc } from "./sanitize-doc";

describe("sanitizeDoc", () => {
  it("strips target, rel and class from links so the schema accepts the doc", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "hi",
              marks: [
                { type: "bold" },
                {
                  type: "link",
                  attrs: { href: "https://example.com", target: "_blank", rel: "x", class: "y" },
                },
              ],
            },
          ],
        },
      ],
    };
    expect(RichTextDocSchema.safeParse(doc).success).toBe(false);
    const clean = sanitizeDoc(doc);
    expect(RichTextDocSchema.safeParse(clean).success).toBe(true);
  });

  it("drops TipTap's null attrs and the default list start (15.5)", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "codeBlock", attrs: { language: null }, content: [{ type: "text", text: "x" }] },
        { type: "orderedList", attrs: { start: 1, type: null, checks: true }, content: [] },
        { type: "orderedList", attrs: { start: 4 }, content: [] },
      ],
    };
    expect(sanitizeDoc(doc).content).toEqual([
      { type: "codeBlock", content: [{ type: "text", text: "x" }] },
      { type: "orderedList", attrs: { checks: true }, content: [] },
      { type: "orderedList", attrs: { start: 4 }, content: [] },
    ]);
  });
});
