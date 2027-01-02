import { describe, expect, it } from "vitest";
import { canPreview, linksToPreview, linksToSite } from "./preview-links.js";

const ADMIN = "https://admin.site.test";
const SITE = "https://site.test";
const inPreview = (html: string, path = "/en/about/") => linksToPreview(html, path, [ADMIN, SITE]);
const to = (address: string) => `<a href="?path=${encodeURIComponent(address)}">x</a>`;

describe("links of a theme preview", () => {
  it.each([
    ["a page", "/en/contact/", "/en/contact/"],
    ["a page in a right-to-left language", "/fa/%D8%AE%D8%A8%D8%B1/", "/fa/%D8%AE%D8%A8%D8%B1/"],
    ["a category's tag", "/en/category/news/?tag=art", "/en/category/news/?tag=art"],
    ["a full address of the site", "https://site.test/en/contact/", "/en/contact/"],
    ["an address beside the page", "../contact/", "/en/contact/"],
    ["the language switch", "/lang/fa?next=%2Ffa%2Fabout%2F", "/fa/about/"],
    ["a language switch to another site", "/lang/fa?next=%2F%2Fevil.test%2F", "/fa/"],
    ["an admin screen", "/posts", "/posts"],
    ["letters written as codes", "&#47;en&#x2f;contact/", "/en/contact/"],
  ])("keep %s in the preview", (_name, link, page) => {
    expect(inPreview(`<a href="${link}">x</a>`)).toBe(to(page));
  });

  it.each([
    "https://other.test/en/",
    "//other.test/en/",
    "mailto:a@site.test",
    "tel:+491234",
    "#part",
    "/media/a.webp",
  ])("leave %s as it is", (link) => {
    const html = `<a class="b" href="${link}">x</a>`;
    expect(inPreview(html)).toBe(html);
  });

  it("are found however the theme writes them, and only in links", () => {
    expect(inPreview(`<a title='a > b' HREF='/en/x/'>x</a>`)).toContain(`HREF="?path=%2Fen%2Fx%2F"`);
    expect(inPreview("<a href=/en/x/ class=c>x</a>")).toBe(`<a href="?path=%2Fen%2Fx%2F" class=c>x</a>`);
    expect(inPreview(`<map><area href="/en/x/"></map>`)).toContain("?path=");
    for (const html of [`<link rel="icon" href="/a.png">`, `<abbr href="/en/x/">`, `<p>href="/en/x/"</p>`])
      expect(inPreview(html)).toBe(html);
  });

  it("keep the part of the page they point to, safely written", () => {
    expect(inPreview(`<a href='/en/x/#a"b&amp;c'>x</a>`)).toBe(
      `<a href="?path=%2Fen%2Fx%2F#a%22b&amp;c">x</a>`,
    );
  });
});

describe("links of a guest preview", () => {
  it("go to the public site, and never name the preview", () => {
    const html = `<a href="/en/about/#team">a</a><a href="/lang/fa?next=%2Ffa%2F&amp;x=1">b</a><a href="https://other.test/">c</a>`;
    expect(linksToSite(html, ADMIN, SITE)).toBe(
      `<a href="https://site.test/en/about/#team">a</a><a href="https://site.test/lang/fa?next=%2Ffa%2F&amp;x=1">b</a><a href="https://other.test/">c</a>`,
    );
  });
});

describe("canPreview", () => {
  it("takes pages, categories and plugin items, in any letters", () => {
    for (const address of ["/", "/en/", "/fa/خبر/", "/fa/%D8%AE/", "/en/category/a/2/?tag=b", "/en/books/a/"])
      expect(canPreview(address), address).toBe(true);
  });

  it("refuses the search page, files, screens of the admin and other sites", () => {
    for (const address of [
      "/en/search/",
      "/rss-en.xml",
      "/posts",
      "//evil.test/",
      "/\\evil.test/",
      "en/",
      "/a/b/c/d/e/",
    ])
      expect(canPreview(address), address).toBe(false);
  });
});
