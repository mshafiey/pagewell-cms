import { describe, expect, it } from "vitest";
import { INLINE_IMAGE_WARNING, INNER_LINK_WARNING } from "./internal/markdown-inline.js";
import {
  BRACKET_LINK_WARNING,
  EMPTY_LINK_WARNING,
  markdownToDoc,
  SPACE_LINK_WARNING,
} from "./markdown-in.js";

const t = (text: string, marks?: unknown[]) =>
  marks ? { type: "text", text, marks } : { type: "text", text };
const p = (...content: unknown[]) => ({ type: "paragraph", content });

describe("links in markdown", () => {
  it("an https or /path address with balanced brackets is a link", () => {
    const wiki = "https://en.wikipedia.org/wiki/Mercury_(planet)";
    const res = markdownToDoc(
      `Read [Mercury](${wiki}), [Java](https://x.example/Java_%28lang%29) and [us](/a_(b))`,
    );
    expect(res.warnings).toEqual([]);
    const hrefs = [...JSON.stringify(res.doc).matchAll(/"href":"([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual([wiki, "https://x.example/Java_%28lang%29", "/a_(b)"]);
  });

  it("javascript: with brackets is never a link, and the warning says why", () => {
    for (const address of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,(x)"]) {
      const res = markdownToDoc(`Click [here](${address}) now`);
      expect(JSON.stringify(res.doc)).not.toContain('"link"');
      expect(res.warnings).toHaveLength(1);
      expect(res.warnings[0]).toContain("is not a /path or https:// address; kept as plain text");
    }
  });

  it("an address with an unclosed bracket stays plain text, with a warning without 'javascript'", () => {
    const res = markdownToDoc("See [this](https://example.com/a_(b) now");
    expect(res.warnings).toEqual([BRACKET_LINK_WARNING]);
    expect(BRACKET_LINK_WARNING).not.toContain("javascript");
    expect(JSON.stringify(res.doc)).not.toContain('"link"');
    expect(markdownToDoc("A [link](https://example.com/a) and (a note)").warnings).toEqual([]);
    expect(markdownToDoc("[a](https://example.com/x((y)))").warnings).toEqual([BRACKET_LINK_WARNING]);
  });

  it("a link text may hold brackets one level deep", () => {
    const res = markdownToDoc("A [text [with] bracket](https://example.com/c) link and [1] a note.");
    expect(res.warnings).toEqual([]);
    expect(res.doc.content).toEqual([
      p(
        t("A "),
        t("text [with] bracket", [{ type: "link", attrs: { href: "https://example.com/c" } }]),
        t(" link and [1] a note."),
      ),
    ]);
    // A lone bracket in the text is still no link.
    expect(JSON.stringify(markdownToDoc("A [text [with bracket](https://example.com/c)").doc)).toContain(
      '"with bracket"',
    );
  });

  it("a link address with a space stays plain text and says why", () => {
    for (const line of ["A [space](https://example.com/a b) link.", '[x](https://a.example "title")']) {
      const res = markdownToDoc(line);
      expect(res.warnings).toEqual([SPACE_LINK_WARNING]);
      expect(JSON.stringify(res.doc)).not.toContain('"link"');
    }
    expect(markdownToDoc("A [link](https://example.com/a) (and a note)").warnings).toEqual([]);
    // Code is not a link: no warning for a call with two arguments.
    expect(
      markdownToDoc("Call `handlers[i](event, ctx)` here.\n\n```js\ncb[0](a, b);\n```").warnings,
    ).toEqual([]);
  });

  it("an image with brackets in its alt does not turn into a link", () => {
    const res = markdownToDoc("See ![a [b] c](https://img.example/a.png) here");
    expect(JSON.stringify(res.doc)).not.toContain('"link"');
  });

  describe("autolinks and warnings for what is kept as plain text", () => {
    const HTML_WARNING = "HTML is not supported; tags were kept as plain text";
    const linkMark = (href: string) => [{ type: "link", attrs: { href } }];

    it("<https://…> is a link with no HTML warning; real tags still warn", () => {
      const res = markdownToDoc("P5 <https://auto.example/x_y_z> and https://bare.example/y end.");
      expect(res.warnings).toEqual([]);
      expect(res.doc.content?.[0]?.content).toEqual([
        { type: "text", text: "P5 " },
        { type: "text", text: "https://auto.example/x_y_z", marks: linkMark("https://auto.example/x_y_z") },
        { type: "text", text: " and https://bare.example/y end." },
      ]);
      expect(markdownToDoc("a <b>bold</b>").warnings).toEqual([HTML_WARNING]);
      expect(markdownToDoc("<https://a.example/x> and <i>").warnings).toEqual([HTML_WARNING]);
      // Not an address: no link, and never a tag in the output.
      const odd = markdownToDoc("<javascript:alert(1)> <https://>");
      expect(JSON.stringify(odd.doc)).not.toContain('"link"');
    });

    it("a capital scheme is a link; another scheme gets the link warning, not the HTML one", () => {
      const caps = markdownToDoc("end and <HTTPS://CAPS.example/X> done.");
      expect(caps.warnings).toEqual([]);
      expect(caps.doc.content?.[0]?.content?.[1]).toEqual({
        type: "text",
        text: "HTTPS://CAPS.example/X",
        marks: linkMark("https://CAPS.example/X"),
      });
      const script = markdownToDoc("Odd <javascript:alert(1)> end.");
      expect(script.warnings).toEqual([
        'Link "javascript:alert(1)" is not a /path or https:// address; kept as plain text',
      ]);
      expect(script.doc.content?.[0]?.content).toEqual([
        { type: "text", text: "Odd <javascript:alert(1)> end." },
      ]);
      expect(markdownToDoc("<JavaScript:alert(1)> <mailto:a@b.example> <https://>").warnings).toHaveLength(3);
      expect(JSON.stringify(markdownToDoc("<JavaScript:alert(1)> <data:text/html,x>").doc)).not.toContain(
        '"link"',
      );
      // Real tags still get the HTML warning.
      expect(markdownToDoc('<a href="x:y">t</a>').warnings).toEqual([HTML_WARNING]);
      expect(markdownToDoc("<b>t</b> <br/>").warnings).toEqual([HTML_WARNING]);
    });

    it("a link inside a link text: the outer link stays, the warning says the inner one was dropped", () => {
      const res = markdownToDoc("P1 [a [b](https://x.example/b) c](https://y.example/a) end.");
      expect(res.warnings).toEqual([INNER_LINK_WARNING]);
      expect(JSON.stringify(res.doc)).toContain("https://y.example/a");
      expect(JSON.stringify(res.doc)).not.toContain("https://x.example/b");
      // An autolink in a link text says the same.
      const inner = markdownToDoc("A [see <https://in.example/a> here](https://out.example/b) end");
      expect(inner.warnings).toEqual([INNER_LINK_WARNING]);
      expect(inner.doc.content?.[0]?.content?.[1]).toEqual({
        type: "text",
        text: "see https://in.example/a here",
        marks: linkMark("https://out.example/b"),
      });
    });

    it("a space before the address, and a link with no text, each get their warning", () => {
      expect(markdownToDoc("P3 [s]( https://example.com/s) end.").warnings).toEqual([SPACE_LINK_WARNING]);
      expect(markdownToDoc("P4 [](https://example.com/empty) end.").warnings).toEqual([EMPTY_LINK_WARNING]);
      expect(markdownToDoc("P4 [](/path) end.").warnings).toEqual([EMPTY_LINK_WARNING]);
    });

    it("an image in a paragraph with brackets in its alt keeps the alt and names media:<id>", () => {
      const res = markdownToDoc("See ![a [b] c](https://img.example/a.png) here");
      expect(res.warnings).toEqual([INLINE_IMAGE_WARNING]);
      expect(res.doc.content?.[0]?.content).toEqual([{ type: "text", text: "See a [b] c here" }]);
      expect(INLINE_IMAGE_WARNING).toContain("media:<id>");
    });

    it("code is not a link problem: no warning", () => {
      expect(markdownToDoc("Call `a[](b)` and `list[i]( x)` and `!f[x](y)`.").warnings).toEqual([]);
    });
  });

  it("hostile bracket input stays fast", () => {
    const inputs = [
      "[".repeat(300_000),
      "[a](".repeat(75_000),
      "[[a]".repeat(75_000),
      "[a [b] ".repeat(40_000),
      // The image rule, the autolink rule and the warning checks.
      "![".repeat(150_000),
      "![a [b] ".repeat(40_000),
      "![a](".repeat(60_000),
      "<https://a".repeat(30_000),
      "<a:".repeat(100_000),
      `<${"a".repeat(300_000)}`,
      `<a:${"b".repeat(300_000)}`,
      "<".repeat(300_000),
      `](${" ".repeat(300_000)}`,
      "](  ".repeat(75_000),
      "[](/".repeat(75_000),
    ];
    for (const input of inputs) {
      const start = Date.now();
      markdownToDoc(input);
      expect(Date.now() - start).toBeLessThan(500);
    }
  });
});
