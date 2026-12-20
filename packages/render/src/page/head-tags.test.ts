import { describe, expect, it } from "vitest";
import { toHtml } from "../internal/html.js";
import { headTagsHtml } from "./head-tags.js";

describe("plugin head tags", () => {
  it("print the allow-listed attributes with every value escaped", () => {
    const out = toHtml(
      headTagsHtml([
        {
          kind: "script",
          src: "https://cdn.example.com/c.js",
          defer: true,
          data: { "data-site": '{"t":"<x>"}' },
        },
        { kind: "meta", name: "counter", content: '"><script>' },
        { kind: "link", rel: "preconnect", href: "https://cdn.example.com" },
      ]),
    );
    expect(out).toBe(
      '<script src="https://cdn.example.com/c.js" defer data-site="{&quot;t&quot;:&quot;&lt;x&gt;&quot;}"></script>' +
        '<meta name="counter" content="&quot;&gt;&lt;script&gt;">' +
        '<link rel="preconnect" href="https://cdn.example.com">',
    );
  });

  it("print nothing without tags", () => {
    expect(toHtml(headTagsHtml())).toBe("");
  });
});
