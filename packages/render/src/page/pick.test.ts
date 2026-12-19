import { describe, expect, it } from "vitest";
import { mark, placeMarks, plain } from "./pick.js";

describe("marks", () => {
  it("puts the address on the element, or around a part of its text", () => {
    expect(placeMarks(`<h2 class="x">${mark("Hi", "s:a.data.heading")}</h2>`)).toBe(
      '<h2 class="x" data-r="s:a.data.heading">Hi</h2>',
    );
    expect(placeMarks(`<p>by ${mark("Ana", "s:a.data.by")}</p>`)).toBe(
      '<p>by <pw-t data-r="s:a.data.by">Ana</pw-t></p>',
    );
  });

  it("keeps attributes clean and puts a photo's address on the photo", () => {
    expect(placeMarks(`<img src="${mark("/m/1.webp", "s:a.data.mediaId")}" alt="${mark("x", "y")}">`)).toBe(
      '<img data-r="s:a.data.mediaId" src="/m/1.webp" alt="x">',
    );
  });

  it("never takes an address from text that could break out of the attribute", () => {
    const html = placeMarks('<p>\uE000" onclick="x\uE001hi\uE002</p>');
    expect(html).not.toContain("data-r");
    expect(html.startsWith("<p>")).toBe(true);
  });

  it("gives the row of an entry the entry's address", () => {
    const row = `<li><b>${mark("A", "s:a.data.items.1.title")}</b><span>${mark("B", "s:a.data.items.1.body")}</span></li>`;
    expect(placeMarks(`<ul>${row}</ul>`)).toContain('<li data-r="s:a.data.items.1"><b data-r=');
  });

  it("does not believe marks that somebody typed into a text, and hides nothing", () => {
    const forged = "\uE000look.hours\uE001Open now\uE002";
    expect(placeMarks(`<h2>${mark(forged, "s:a.data.heading")}</h2>`)).toBe(
      '<h2 data-r="s:a.data.heading">Open now</h2>',
    );
    expect(placeMarks(`<p>${forged}</p>`)).toBe("<p>Open now</p>");
    expect(placeMarks(`<p>\uE000 ${mark("words", "s:a.data.x")} rest</p>`)).toContain(
      "words</pw-t> rest</p>",
    );
    expect(placeMarks(`<img alt="a\uE000" src="${mark("/m/1.webp", "s:a.data.mediaId")}">`)).toBe(
      '<img data-r="s:a.data.mediaId" alt="a" src="/m/1.webp">',
    );
  });

  it("stays fast on a text full of mark characters", () => {
    const start = performance.now();
    placeMarks(`<p>${mark("\uE000".repeat(200_000), "s:a.data.x")}${"\uE000a".repeat(200_000)}</p>`);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("keeps an outer row apart from the rows inside it", () => {
    const tag = `<ul><li>${mark("Vegan", "s:a.data.items.0.tags")}</li></ul>`;
    const html = placeMarks(`<li><b>${mark("A", "s:a.data.items.0.title")}</b>${tag}</li>`);
    expect(html).toContain('<li data-r="s:a.data.items.0"><b');
    expect(html).toContain('<li data-r="s:a.data.items.0.tags">Vegan</li>');
  });

  it("reads the text back without marks", () => {
    expect(plain(mark("One\nTwo | 3", "s:a.data.x"))).toBe("One\nTwo | 3");
  });
});
