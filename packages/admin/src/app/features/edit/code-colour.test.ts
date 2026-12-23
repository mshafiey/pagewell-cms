import { describe, expect, it } from "vitest";
import { colourCode, formatCode } from "./code-colour";

const join = (name: string, text: string) =>
  colourCode(name, text)
    .map((b) => b.text)
    .join("");
const kinds = (name: string, text: string) =>
  Object.fromEntries(colourCode(name, text).map((b) => [b.text.trim(), b.kind]));

describe("code colour (32.9a)", () => {
  it("keeps every character of a file", () => {
    const html = '<a href="{{url}}" class=top>{{label}}</a><!-- x -->{{! note }}"text"';
    const css = '@media (min-width:600px){.a:hover{color:var(--brand-accent);content:"}"}}';
    expect(join("page.html", html)).toBe(html);
    expect(join("theme.css", css)).toBe(css);
  });

  it("colours tags, attributes, data and notes of a template; quotes in the text stay plain", () => {
    const k = kinds("page.html", '<h1 class="big">{{page.title}}</h1>{{! why }} say "hi"');
    expect(k).toMatchObject({ "<h1": "tag", class: "attr", '"big"': "str", "{{page.title}}": "data" });
    expect(k).toMatchObject({ "{{! why }}": "note", "</h1>": "tag", 'say "hi"': "" });
  });

  it("colours selectors, properties and variables of the CSS", () => {
    const k = kinds("theme.css", "/* top */ .a:hover{color:var(--brand-ink)}");
    expect(k).toMatchObject({ "/* top */": "note", "var(--brand-ink)": "data", color: "prop" });
    expect(colourCode("theme.css", ".a:hover{")[0]).toEqual({ text: ".a:hover", kind: "tag" });
  });

  it("breaks up only long lines: one declaration or one tag per line", () => {
    const short = ".a{color:red}";
    expect(formatCode("theme.css", short)).toBe(short);
    const long = `.a{color:red;margin:0}${".b{padding:1px}".repeat(12)}`;
    expect(formatCode("theme.css", long).split("\n").slice(0, 5)).toEqual([
      ".a {",
      "  color:red;",
      "  margin:0",
      "}",
      ".b {",
    ]);
    expect(formatCode("layout.html", "<p>x</p>".repeat(30)).split("\n")).toHaveLength(30);
    expect(formatCode("theme.css", `a{content:"x;{y}"}${" ".repeat(170)}`)).toBe('a {\n  content:"x;{y}"\n}');
  });
});
