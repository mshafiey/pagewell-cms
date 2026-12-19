import { describe, expect, it } from "vitest";
import { RICH_TEXT_LIMITS, RichTextDocSchema } from "./rich-text.js";

const doc = (content: unknown[]) => ({ type: "doc", content });
const paragraph = (text: string, marks?: unknown[]) => ({
  type: "paragraph",
  content: [{ type: "text", text, ...(marks ? { marks } : {}) }],
});

describe("RichTextDocSchema", () => {
  it("accepts paragraphs in an RTL and an LTR language", () => {
    const parsed = RichTextDocSchema.safeParse(doc([paragraph("نیم‌فاصله"), paragraph("Hello")]));
    expect(parsed.success).toBe(true);
  });

  it("accepts a link mark with a safe href and refuses javascript:", () => {
    const link = (href: string) => [{ type: "link", attrs: { href } }];
    expect(RichTextDocSchema.safeParse(doc([paragraph("a", link("/about"))])).success).toBe(true);
    expect(RichTextDocSchema.safeParse(doc([paragraph("a", link("javascript:alert(1)"))])).success).toBe(
      false,
    );
  });

  it("refuses unknown node types, unknown attrs and extra link attrs", () => {
    expect(RichTextDocSchema.safeParse(doc([{ type: "html", text: "<b>x</b>" }])).success).toBe(false);
    expect(RichTextDocSchema.safeParse(doc([{ type: "paragraph", attrs: { style: "x" } }])).success).toBe(
      false,
    );
    const target = [{ type: "link", attrs: { href: "/a", target: "_blank" } }];
    expect(RichTextDocSchema.safeParse(doc([paragraph("a", target)])).success).toBe(false);
  });

  it("refuses a document nested deeper than the limit", () => {
    let node: Record<string, unknown> = { type: "paragraph" };
    for (let i = 0; i < RICH_TEXT_LIMITS.depth + 1; i++) node = { type: "blockquote", content: [node] };
    const parsed = RichTextDocSchema.safeParse(doc([node]));
    expect(parsed.error?.issues[0]?.message).toBe("Document is nested too deeply");
  });

  it("refuses a document with too much text", () => {
    const big = Array.from({ length: 11 }, () => paragraph("x".repeat(20_000)));
    const parsed = RichTextDocSchema.safeParse(doc(big));
    expect(parsed.error?.issues[0]?.message).toBe("Document has too much text");
  });
});
