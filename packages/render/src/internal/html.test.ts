import { describe, expect, it } from "vitest";
import { EMPTY, html, raw, toHtml } from "./html.js";

describe("html", () => {
  it("escapes every interpolated text", () => {
    expect(toHtml(html`<p title="${`"'&`}">${"<b>"}</p>`)).toBe('<p title="&quot;&#39;&amp;">&lt;b&gt;</p>');
  });

  it("prints its own parts and `raw` as they are, and joins lists", () => {
    const items = ["a", "<b>"].map((t) => html`<li>${t}</li>`);
    expect(toHtml(html`<ul>${items}${raw("<hr>")}</ul>`)).toBe("<ul><li>a</li><li>&lt;b&gt;</li><hr></ul>");
  });

  it("prints numbers, and nothing for null, undefined, booleans and EMPTY", () => {
    expect(toHtml(html`${1}${null}${undefined}${false}${true}${EMPTY}|`)).toBe("1|");
  });

  it("does not take a look-alike object for safe markup", () => {
    const fake = { toString: () => "<script>" } as unknown as string;
    expect(toHtml(html`${fake}`)).not.toContain("<script>");
  });
});
