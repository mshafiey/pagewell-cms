import { describe, expect, it } from "vitest";
import { MAX_PART_DEPTH, parseTemplate, renderTemplate, TemplateError } from "./theme-engine.js";

const r = (src: string, data: unknown, parts: Record<string, string> = {}) =>
  renderTemplate(
    parseTemplate(src),
    data,
    Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, parseTemplate(v)])),
  );

describe("theme engine", () => {
  it("escapes every printed value", () => {
    expect(r("<h1>{{title}}</h1>", { title: `<script>"x" & 'y'</script>` })).toBe(
      "<h1>&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;</h1>",
    );
  });

  it("prints server-made *Html fields as they are", () => {
    expect(r("{{post.bodyHtml}}", { post: { bodyHtml: "<p>Hi</p>" } })).toBe("<p>Hi</p>");
  });

  it("follows dotted paths and prints numbers, never objects or booleans", () => {
    expect(r("{{a.b}} {{n}} {{o}} {{t}}", { a: { b: "x" }, n: 3, o: { z: 1 }, t: true })).toBe("x 3  ");
  });

  it("hands each repeated item and its HTML to the caller, for the editor's marks", () => {
    const each = (item: unknown, html: string, i: number) => `[${i}:${(item as { id: string }).id}]${html}`;
    const html = renderTemplate(
      parseTemplate("{{#s}}<p>{{t}}</p>{{/s}}"),
      {
        s: [
          { id: "a", t: "A" },
          { id: "b", t: "B" },
        ],
      },
      {},
      each,
    );
    expect(html).toBe("[0:a]<p>A</p>[1:b]<p>B</p>");
  });

  it("repeats a list and finds outer names from inside it", () => {
    const html = r("{{#posts}}<a href={{url}}>{{title}} · {{site}}</a>{{/posts}}", {
      site: "Example",
      posts: [
        { url: "/a", title: "A" },
        { url: "/b", title: "B" },
      ],
    });
    expect(html).toBe("<a href=/a>A · Example</a><a href=/b>B · Example</a>");
  });

  it("shows a section once for an object or true, and not for empty values", () => {
    expect(
      r("{{#box}}[{{title}}]{{/box}}{{#on}}on{{/on}}{{#none}}x{{/none}}{{#empty}}x{{/empty}}", {
        box: { title: "T" },
        on: true,
        none: null,
        empty: [],
      }),
    ).toBe("[T]on");
  });

  it("shows an inverted section only when the value is empty", () => {
    expect(r("{{^posts}}No posts yet{{/posts}}", { posts: [] })).toBe("No posts yet");
    expect(r("{{^posts}}No posts yet{{/posts}}", { posts: [1] })).toBe("");
  });

  it("prints the current item with a dot", () => {
    expect(r("{{#tags}}<i>{{.}}</i>{{/tags}}", { tags: ["a", "<b>"] })).toBe("<i>a</i><i>&lt;b&gt;</i>");
  });

  it("renders parts with the current data, and skips unknown parts", () => {
    expect(
      r("{{#cards}}{{>card}}{{/cards}}{{>pw.missing}}", { cards: [{ t: "A" }] }, { card: "<b>{{t}}</b>" }),
    ).toBe("<b>A</b>");
  });

  it("prints nothing for a part named like an object member", () => {
    expect(r("a{{>constructor}}{{>toString}}b", {})).toBe("ab");
  });

  it("ignores comments", () => {
    expect(r("a{{! a note }}b", {})).toBe("ab");
  });

  it("does not read inherited object members", () => {
    expect(r("{{constructor}}{{a.toString}}", { a: {} })).toBe("");
  });

  it("refuses a section that is not closed, or closed by another name", () => {
    expect(() => parseTemplate("{{#a}}x")).toThrow(TemplateError);
    expect(() => parseTemplate("{{#a}}x{{/b}}")).toThrow("closes nothing");
    expect(() => parseTemplate("{{/a}}")).toThrow(TemplateError);
  });

  it("refuses names that are not field names", () => {
    expect(() => parseTemplate("{{a b}}")).toThrow("is not a field name");
    expect(() => parseTemplate("{{>../x}}")).toThrow("is not a part name");
  });

  it("gives the position of a parse error", () => {
    expect(() => parseTemplate("abc{{#x}}")).toThrow(expect.objectContaining({ at: 3 }));
  });

  it("refuses triple braces", () => {
    expect(() => parseTemplate("{{{x}}}")).toThrow("Triple braces");
  });

  it("stops a part that includes itself", () => {
    expect(() => r("{{>loop}}", {}, { loop: "x{{>loop}}" })).toThrow(`deeper than ${MAX_PART_DEPTH}`);
  });

  it("keeps right-to-left text as written", () => {
    expect(r('<h1 dir="{{dir}}">{{t}}</h1>', { dir: "rtl", t: "نان تازه" })).toBe(
      '<h1 dir="rtl">نان تازه</h1>',
    );
  });
});

describe("section by kind", () => {
  const page = "{{#sections}}{{>section}}{{/sections}}";
  const sections = [
    { kind: "hero", heading: "Hi" },
    { kind: "list-prices", heading: "Bread" },
    { kind: "unknown", heading: "Nothing" },
    { kind: "../x", heading: "Bad" },
  ];
  const parts = { "section-hero": "<h1>{{heading}}</h1>", "section-list-prices": "<h2>{{heading}}</h2>" };

  it("draws each section with the part of its kind; a kind without one shows nothing", () => {
    expect(r(page, { sections }, parts)).toBe("<h1>Hi</h1><h2>Bread</h2>");
  });

  it("a theme's own section part comes first", () => {
    expect(r(page, { sections }, { ...parts, section: "<p>{{kind}}</p>" })).toBe(
      "<p>hero</p><p>list-prices</p><p>unknown</p><p>../x</p>",
    );
  });
});
