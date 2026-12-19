import { RichTextDocSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { markdownToDoc } from "./markdown-in.js";
import { docToMarkdown } from "./markdown-out.js";

const ID = "01JC00000000000000000000M1";
const doc = (md: string) => markdownToDoc(md).doc.content;
const t = (text: string, marks?: unknown[]) =>
  marks ? { type: "text", text, marks } : { type: "text", text };
const p = (...content: unknown[]) => ({ type: "paragraph", content });

describe("markdown → rich text", () => {
  it("headings and paragraphs; lines of one paragraph join", () => {
    expect(doc("## Our story\n\nWe opened\nin 2015.")).toEqual([
      { type: "heading", attrs: { level: 2 }, content: [t("Our story")] },
      p(t("We opened in 2015.")),
    ]);
  });

  it("bold, italic, strike, code and links, nested", () => {
    expect(doc("A **bold _both_** and _it_ ~~old~~ `x` [site](https://a.example/b)")).toEqual([
      p(
        t("A "),
        t("bold ", [{ type: "bold" }]),
        t("both", [{ type: "bold" }, { type: "italic" }]),
        t(" and "),
        t("it", [{ type: "italic" }]),
        t(" "),
        t("old", [{ type: "strike" }]),
        t(" "),
        t("x", [{ type: "code" }]),
        t(" "),
        t("site", [{ type: "link", attrs: { href: "https://a.example/b" } }]),
      ),
    ]);
  });

  it("snake_case words and escaped stars stay text", () => {
    expect(doc("call list_posts and 2 \\* 3")).toEqual([p(t("call list_posts and 2 * 3"))]);
  });

  it("bullet and numbered lists, nested by indent, with a start number", () => {
    const [ul, ol] = doc("- one\n- two\n  - deep\n\n3. three\n4. four");
    expect(ul).toEqual({
      type: "bulletList",
      content: [
        { type: "listItem", content: [p(t("one"))] },
        {
          type: "listItem",
          content: [
            p(t("two")),
            { type: "bulletList", content: [{ type: "listItem", content: [p(t("deep"))] }] },
          ],
        },
      ],
    });
    expect(ol).toMatchObject({ type: "orderedList", attrs: { start: 3 } });
  });

  it("quotes, rules, images by media id, code and hard breaks", () => {
    expect(
      doc(`> Said *well*\n\n---\n\n![A cup](media:${ID})\n\n\`\`\`js\nlet a\n\`\`\`\n\nline  \nnext`),
    ).toEqual([
      { type: "blockquote", content: [p(t("Said "), t("well", [{ type: "italic" }]))] },
      { type: "horizontalRule" },
      { type: "image", attrs: { mediaId: ID, alt: "A cup" } },
      { type: "codeBlock", attrs: { language: "js" }, content: [t("let a")] },
      p(t("line"), { type: "hardBreak" }, t("next")),
    ]);
  });

  it("keeps right-to-left text as written", () => {
    expect(doc("## داستان ما\n\nنان **تازه** هر روز.")).toEqual([
      { type: "heading", attrs: { level: 2 }, content: [t("داستان ما")] },
      p(t("نان "), t("تازه", [{ type: "bold" }]), t(" هر روز.")),
    ]);
  });

  it("the inline node budget is per call: a huge document does not cut the next one short", () => {
    markdownToDoc("~~a~~ ".repeat(6_000));
    expect(doc("**b**")).toEqual([p(t("b", [{ type: "bold" }]))]);
  });

  it("anything else is a warning, never an error, and never HTML", () => {
    const res = markdownToDoc(
      "| a | b |\n\n<b>hi</b>\n\n[x](javascript:alert)\n\n![no](https://x.example/a.png)\n\ntext ![i](media:bad) end",
    );
    expect(res.warnings).toHaveLength(5);
    expect(RichTextDocSchema.safeParse(res.doc).success).toBe(true);
    expect(JSON.stringify(res.doc)).not.toContain("javascript:");
    expect(JSON.stringify(res.doc)).toContain("<b>hi</b>"); // a text node: the renderer escapes it
  });
});

describe("rich text → markdown and back", () => {
  const sample = [
    "# Title",
    "Text with **bold**, *italic*, ~~strike~~, `code` and [a link](/en/about).",
    "- one\n- two\n  1. deep\n  2. deeper",
    "> A quote",
    "---",
    `![Photo](media:${ID})`,
    "Line\\\nbreak and 2 \\* 3",
  ].join("\n\n");

  it("round trip keeps the text", () => {
    const { doc: d, warnings } = markdownToDoc(sample);
    expect(warnings).toEqual([]);
    expect(RichTextDocSchema.safeParse(d).success).toBe(true);
    expect(docToMarkdown(d).markdown).toBe(sample);
  });

  it("review cases round trip: bold+italic, touching marks, numbers, brackets in links, C#", () => {
    const d = (content: unknown[]) => ({ type: "doc" as const, content: content as never[] });
    const cases = [
      d([p(t("both", [{ type: "bold" }, { type: "italic" }]))]),
      d([
        p(
          t("b", [{ type: "bold" }]),
          t("c", [{ type: "bold" }, { type: "italic" }]),
          t("d", [{ type: "italic" }]),
        ),
      ]),
      d([p(t("1. not a list"))]),
      d([p(t("wiki", [{ type: "link", attrs: { href: "https://a.example/x_(y)" } }]))]),
      d([{ type: "heading", attrs: { level: 2 }, content: [t("C#")] }]),
    ];
    for (const c of cases) {
      const back = markdownToDoc(docToMarkdown(c).markdown).doc;
      // Same meaning: marks in any order, "(" ")" in a link written as %28 %29.
      const href = (x: unknown) =>
        JSON.stringify(x, (k, v) => (k === "marks" ? [...v].sort((a, b) => a.type.localeCompare(b.type)) : v))
          .replace(/%28/g, "(")
          .replace(/%29/g, ")");
      expect(href(back)).toBe(href(c));
    }
  });

  it("a list item can hold paragraphs, code and a nested list, with blank lines", () => {
    const md = "- first\n\n  more of first\n\n  ```\n  code\n  ```\n- second\n  - deep";
    const [ul] = doc(md) as { content: { content: { type: string }[] }[] }[];
    expect(ul?.content.map((i) => i.content.map((c) => c.type))).toEqual([
      ["paragraph", "paragraph", "codeBlock"],
      ["paragraph", "bulletList"],
    ]);
    const again = markdownToDoc(docToMarkdown(markdownToDoc(md).doc).markdown).doc;
    expect(again).toEqual(markdownToDoc(md).doc);
  });

  it("no link inside a link; an unclosed code block warns", () => {
    expect(JSON.stringify(doc("[[a](/x)](/y)")).match(/"link"/g)).toHaveLength(1);
    expect(markdownToDoc("```\ncode").warnings).toHaveLength(1);
  });

  it("parts Markdown cannot say come back as a quote with a warning", () => {
    const callout = { type: "callout", attrs: { kind: "info", title: "In short" }, content: [p(t("Fast."))] };
    const res = docToMarkdown({ type: "doc", content: [callout as never] });
    expect(res.markdown).toBe("> **In short**\n>\n> Fast.");
    expect(res.warnings).toHaveLength(1);
  });

  it("60 KB of Markdown converts in a few milliseconds", () => {
    const chunk = `${sample}\n\nA long paragraph with **bold** and [links](/x) ${"word ".repeat(80)}\n\n`;
    const big = chunk.repeat(Math.ceil(60_000 / chunk.length)).slice(0, 60_000);
    const time = () => {
      const t0 = Date.now();
      markdownToDoc(big);
      return Date.now() - t0;
    };
    time(); // warm up: the first run is not optimized yet
    const warm = Math.min(...Array.from({ length: 5 }, time));
    // A request has about 10 ms of CPU; the bound leaves room for a shared CI runner and still catches quadratic work.
    expect(warm).toBeLessThan(50);
  });

  it("hostile 30 KB inputs stay fast and never overflow the stack", () => {
    const n = 30_000;
    const inputs = {
      heading: `# x${" ".repeat(n)}x`,
      spaces: `x${" ".repeat(n)}x`,
      brackets: "[".repeat(n),
      images: "![".repeat(n / 2),
      links: "[a](".repeat(n / 4),
      html: "<a".repeat(n / 2),
      quotes: "> ".repeat(n / 2),
      lists: "- ".repeat(n / 2),
      marks: "~~a".repeat(n / 3),
      stars: "**a".repeat(n / 3),
      underscores: "_a ".repeat(n / 3),
    };
    for (const [name, md] of Object.entries(inputs)) {
      markdownToDoc(md); // warm
      const t0 = Date.now();
      markdownToDoc(md);
      const ms = Date.now() - t0;
      expect(ms < 100 ? true : `${name}: ${ms.toFixed(1)} ms`).toBe(true);
    }
    const deep = markdownToDoc("> ".repeat(2000));
    expect(RichTextDocSchema.safeParse(deep.doc).success).toBe(true);
    expect(deep.warnings[0]).toContain("nest at most");
  });
});

describe("players of other sites in Markdown", () => {
  it("a service link alone in its paragraph is a player, and comes back as the link", () => {
    const md =
      "Watch it:\n\nhttps://youtu.be/dQw4w9WgXcQ\n\nhttps://open.spotify.com/show/7makk4oTQel546B0PZlDM5";
    const { doc, warnings } = markdownToDoc(md);
    expect(warnings).toEqual([]);
    expect(doc.content.slice(1)).toEqual([
      { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } },
      { type: "embed", attrs: { provider: "spotify", embedId: "show/7makk4oTQel546B0PZlDM5" } },
    ]);
    const back = docToMarkdown(doc);
    expect(back.markdown).toContain("\n\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n\n");
    expect(markdownToDoc(back.markdown).doc).toEqual(doc);
  });

  it("a link of another site, or a link inside a sentence, stays text", () => {
    const { doc } = markdownToDoc(
      "https://evil.example/watch?v=dQw4w9WgXcQ\n\nSee https://youtu.be/dQw4w9WgXcQ now",
    );
    expect(doc.content.map((n) => n.type)).toEqual(["paragraph", "paragraph"]);
  });
});
