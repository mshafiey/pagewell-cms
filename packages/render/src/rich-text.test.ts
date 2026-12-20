import type { RichTextDoc, RichTextNode } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { renderRichText } from "./rich-text.js";

const doc = (...content: unknown[]) => ({ type: "doc", content }) as unknown as RichTextDoc;
const text = (value: string, marks?: unknown[]) =>
  ({ type: "text", text: value, ...(marks ? { marks } : {}) }) as unknown as RichTextNode;
const para = (...content: RichTextNode[]) => ({ type: "paragraph", content });

describe("renderRichText", () => {
  it("renders basic blocks with dir=auto in an RTL and an LTR text", () => {
    const html = renderRichText(doc(para(text("سلام ", [{ type: "bold" }]), text("world"))));
    expect(html).toBe('<p dir="auto"><strong>سلام </strong>world</p>');
  });

  it("escapes text", () => {
    const html = renderRichText(doc(para(text("<script>alert(1)</script> \"x\" & 'y'"))));
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&quot;x&quot; &amp; &#39;y&#39;");
  });

  it("drops unsafe link URLs but keeps the text", () => {
    for (const href of [
      "javascript:alert(1)",
      "data:text/html,x",
      " javascript:x",
      "//evil.com",
      "vbscript:x",
    ]) {
      const html = renderRichText(doc(para(text("hi", [{ type: "link", attrs: { href } }]))));
      expect(html).toBe('<p dir="auto">hi</p>');
    }
  });

  it("renders safe links with rel on external ones", () => {
    const ext = renderRichText(
      doc(para(text("a", [{ type: "link", attrs: { href: "https://example.com/x?a=1&b=2" } }]))),
    );
    expect(ext).toBe(
      '<p dir="auto"><a href="https://example.com/x?a=1&amp;b=2" rel="noopener noreferrer nofollow">a</a></p>',
    );
    const internal = renderRichText(doc(para(text("a", [{ type: "link", attrs: { href: "/about" } }]))));
    expect(internal).toContain('<a href="/about">');
  });

  it("ignores unknown nodes, marks, and attributes", () => {
    const html = renderRichText(
      doc(
        { type: "script", content: [text("x")] },
        {
          type: "paragraph",
          attrs: { onclick: "alert(1)", style: "x" },
          content: [text("ok", [{ type: "weird" }, { type: "bold", attrs: { onmouseover: "x" } }])],
        },
        { type: "iframe", attrs: { src: "https://evil.com" } },
      ),
    );
    expect(html).toBe('<p dir="auto"><strong>ok</strong></p>');
  });

  it("ignores marks named like object members", () => {
    const html = renderRichText(doc(para(text("ok", [{ type: "constructor" }, { type: "toString" }]))));
    expect(html).toBe('<p dir="auto">ok</p>');
  });

  it("builds unique heading ids and reports headings", () => {
    const seen: string[] = [];
    const h = (t: string) => ({ type: "heading", attrs: { level: 2 }, content: [text(t)] });
    const html = renderRichText(doc(h("درباره ما"), h("درباره ما"), h('"><x')), {
      onHeading: (x) => seen.push(x.id),
    });
    expect(seen[0]).toBe("h-درباره-ما");
    expect(seen[1]).toBe("h-درباره-ما-2");
    expect(html).not.toContain('"><x');
    expect(html).toContain('<h2 id="h-درباره-ما" dir="auto">');
  });

  it("clamps heading level and applies the id prefix", () => {
    const html = renderRichText(doc({ type: "heading", attrs: { level: 99 }, content: [text("A")] }), {
      idPrefix: "p-",
    });
    expect(html).toBe('<h6 id="p-a" dir="auto">A</h6>');
  });

  it("renders images only from resolved media with safe URLs", () => {
    const image = (mediaId: string, alt?: string) => ({ type: "image", attrs: { mediaId, alt } });
    const media = {
      good: { url: "https://cdn.example.com/media/a.webp", width: 10, height: 20 },
      bad: { url: "javascript:alert(1)" },
    };
    const html = renderRichText(doc(image("good", 'a"b'), image("bad"), image("missing")), { media });
    expect(html).toBe(
      '<img src="https://cdn.example.com/media/a.webp" alt="a&quot;b" width="10" height="20" loading="lazy" decoding="async">',
    );
  });

  it("gives an image the post's own alt, else the media library's alt in the page's language", () => {
    const image = (alt?: string) => ({
      type: "image",
      attrs: { mediaId: "m", ...(alt !== undefined && { alt }) },
    });
    const media = { m: { url: "/media/a.webp", alt: "Library words" } };
    expect(renderRichText(doc(image("Post words")), { media })).toContain('alt="Post words"');
    expect(renderRichText(doc(image()), { media })).toContain('alt="Library words"');
    expect(renderRichText(doc(image(" ")), { media })).toContain('alt="Library words"');
    expect(renderRichText(doc(image()), { media: { m: { url: "/media/a.webp" } } })).toContain('alt=""');
  });

  it("renders embeds as click-to-load players: nothing is asked from the service before the click", () => {
    const embed = (provider: string, embedId: string) => ({ type: "embed", attrs: { provider, embedId } });
    const labels = { video: "Play the video", audio: "Play", note: "Plays here." };
    const html = renderRichText(
      doc(
        embed("youtube", "dQw4w9WgXcQ"),
        embed("spotify", "episode/7makk4oTQel546B0PZlDM5"),
        embed("evil", "x"),
        embed("vimeo", '1"><script>'),
      ),
      { embed: labels },
    );
    expect(html).toContain('data-pw-embed="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"');
    expect(html).toContain('class="pw-embed pw-embed-audio"');
    expect(html.match(/data-pw-embed=/g)).toHaveLength(2);
    // Nothing a browser loads by itself: no frame, script, image or style from the service; only a link.
    expect(html).not.toMatch(/<iframe|<script|<img|<link|src=|srcset=|url\(/);
    expect(html).toContain(
      '<a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" rel="noopener noreferrer nofollow">YouTube</a>',
    );
  });

  it("an embed without the page's words is the service's link (feeds, plain previews)", () => {
    const html = renderRichText(doc({ type: "embed", attrs: { provider: "vimeo", embedId: "76979871" } }));
    expect(html).toBe(
      '<p class="pw-embed"><a href="https://vimeo.com/76979871" rel="noopener noreferrer nofollow">Vimeo</a></p>',
    );
  });

  it("renders lists, code, quotes", () => {
    const li = (t: string) => ({ type: "listItem", content: [para(text(t))] });
    const html = renderRichText(
      doc(
        { type: "orderedList", attrs: { start: 3 }, content: [li("a")] },
        { type: "codeBlock", attrs: { language: 'x" onload="y' }, content: [text("<b>")] },
        { type: "blockquote", content: [para(text("q"))] },
      ),
    );
    expect(html).toContain('<ol start="3"><li><p dir="auto">a</p></li></ol>');
    expect(html).toContain('<pre dir="ltr"><code>&lt;b&gt;</code></pre>');
    expect(html).toContain('<blockquote dir="auto">');
  });

  it("returns empty for malformed input", () => {
    expect(renderRichText(null as unknown as RichTextDoc)).toBe("");
    expect(renderRichText({ type: "x" } as unknown as RichTextDoc)).toBe("");
  });
  it("stays safe with documents that skipped the schema", () => {
    const html = renderRichText(
      doc(
        { type: "orderedList", attrs: { start: '"><script>x</script>' }, content: [] },
        { type: "heading", attrs: { level: "x" }, content: [text("A")] },
        { type: "embed", attrs: { provider: "constructor", embedId: "x" } },
        { type: "image", attrs: { mediaId: "m" } },
      ),
      { media: { m: { url: "/media/a.webp", width: '1" onload="x' as unknown as number, height: 2 } } },
    );
    expect(html).not.toMatch(/<script|onload|pw-embed|NaN/);
    expect(html).toContain("<ol></ol>");
    expect(html).toContain("<h2 ");
  });
});
