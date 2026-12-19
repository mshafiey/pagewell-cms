import type { RichTextDoc, RichTextNode } from "@pagewell/schemas";
import { RichTextDocSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { PartLabels } from "./internal/rich-text-parts.js";
import { renderRichText } from "./rich-text.js";

// Post parts: info box, tick-off steps, code with copy, good/bad pair, product card, stages.

const labels: PartLabels = {
  copy: "Copy",
  copied: "Copied",
  kinds: { info: "In short", recipe: "Recipe", facts: "Facts", good: "Do", bad: "Don't" },
};
const p = (text: string): RichTextNode => ({ type: "paragraph", content: [{ type: "text", text }] });
const doc = (...content: RichTextNode[]): RichTextDoc => RichTextDocSchema.parse({ type: "doc", content });

describe("post parts", () => {
  it("callout: kind class, own title or the kind's word, escaped", () => {
    const out = renderRichText(doc({ type: "callout", attrs: { kind: "recipe" }, content: [p("Flour")] }), {
      labels,
    });
    expect(out).toBe(
      '<aside class="co co-recipe" dir="auto"><p class="co-t">Recipe</p><p dir="auto">Flour</p></aside>',
    );
    const own = renderRichText(doc({ type: "callout", attrs: { title: "<b>Tip</b>" }, content: [p("x")] }));
    expect(own).toContain('<p class="co-t">&lt;b&gt;Tip&lt;/b&gt;</p>');
  });

  it("good / bad pair side by side", () => {
    const out = renderRichText(
      doc({
        type: "pair",
        content: [
          { type: "callout", attrs: { kind: "good" }, content: [p("Short")] },
          { type: "callout", attrs: { kind: "bad" }, content: [p("Long")] },
        ],
      }),
      { labels },
    );
    expect(out).toMatch(/^<div class="co-pair"><aside class="co co-good".*<aside class="co co-bad"/);
  });

  it("tick-off steps get a checkbox each; plain lists stay plain", () => {
    const li = (t: string): RichTextNode => ({ type: "listItem", content: [p(t)] });
    const out = renderRichText(
      doc({ type: "orderedList", attrs: { checks: true }, content: [li("Grind"), li("Brew")] }),
    );
    expect(out).toContain(
      '<ol class="ticks"><li><label><input type="checkbox"><span><p dir="auto">Grind</p></span></label></li>',
    );
    expect(renderRichText(doc({ type: "orderedList", content: [li("a")] }))).toBe(
      '<ol><li><p dir="auto">a</p></li></ol>',
    );
  });

  it("code: a hidden Copy button with the code, only when labels are given", () => {
    const code: RichTextNode = { type: "codeBlock", content: [{ type: "text", text: 'echo "<hi>"' }] };
    const out = renderRichText(doc(code), { labels });
    expect(out).toContain('data-pw-copy="" data-done="Copied" hidden>Copy</button>');
    expect(renderRichText(doc(code))).toBe('<pre dir="ltr"><code>echo &quot;&lt;hi&gt;&quot;</code></pre>');
  });

  it("product card: photo from the media map, safe link, price", () => {
    const id = "01HZZZZZZZZZZZZZZZZZZZZZ01";
    const node: RichTextNode = {
      type: "product",
      attrs: { mediaId: id, title: "House blend", price: "€9.50", href: "/en/shop/" },
    };
    const out = renderRichText(doc(node), {
      media: { [id]: { url: "/media/2026/11/a.webp", width: 400, height: 300 } },
    });
    expect(out).toContain('<img src="/media/2026/11/a.webp" alt="" width="400" height="300"');
    expect(out).toContain('<a href="/en/shop/">House blend</a>');
    expect(out).toContain('<b class="pc-p">€9.50</b>');
  });

  it("stages open and close; a bad link is refused by the schema", () => {
    const out = renderRichText(
      doc({ type: "details", attrs: { title: "Day 1", open: true }, content: [p("Walk")] }),
    );
    expect(out).toBe(
      '<details class="stage" open><summary dir="auto">Day 1</summary><p dir="auto">Walk</p></details>',
    );
    const bad = { type: "doc", content: [{ type: "product", attrs: { href: "javascript:alert(1)" } }] };
    expect(RichTextDocSchema.safeParse(bad).success).toBe(false);
  });
});
