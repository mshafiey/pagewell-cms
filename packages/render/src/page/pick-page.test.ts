import type { Block } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { editorExtras, sectionWrapper } from "./pick-page.js";
import type { RenderContext } from "./types.js";

// the editor frames the page's own sections only, never another list the theme repeats.
describe("sectionWrapper", () => {
  const sections = [
    { id: "a", kind: "hero" },
    { id: "b", kind: "text" },
  ];
  const each = sectionWrapper(sections, new Set(["b"]));

  it("frames each section with its address and the add buttons around it", () => {
    expect(each(sections[0], "<p>A</p>", 0, sections)).toBe(
      '<button type="button" class="pw-add" data-add="">+ Add section</button><div class="pw-b" data-id="a" data-r="s:a"><p>A</p></div><button type="button" class="pw-add" data-add="a">+ Add section</button>',
    );
    expect(each(sections[1], "<p>B</p>", 1, sections)).toContain('<div class="pw-b pw-hid" data-id="b"');
  });

  it("leaves any other list alone, even one whose items look like sections", () => {
    const other = [{ id: "a", kind: "hero" }];
    expect(each(other[0], "<li>A</li>", 0, other)).toBe("<li>A</li>");
  });
});

// a list section that visitors don't see says why in the editor.
describe("editorExtras", () => {
  const people = { id: "p", type: "list-people", data: { listId: "gone" } } as unknown as Block;
  const _hero = { id: "h", type: "hero", data: {} } as unknown as Block;

  it("names each list section with nothing to show, and is put under it in its frame", () => {
    const notes = editorExtras([people], { lists: {}, media: {} } as unknown as RenderContext);
    expect([...notes]).toEqual([
      ["p", '<p class="pw-note">This section has no list on the website. Visitors don’t see it.</p>'],
    ]);
    const sections = [{ id: "p" }];
    expect(sectionWrapper(sections, new Set(), notes)(sections[0], "", 0, sections)).toContain(
      '<p class="pw-note">This section has no list on the website. Visitors don’t see it.</p></div>',
    );
  });
});

describe("editorExtras: photo place", () => {
  it("gives a section that holds a photo but has none the dashed place to tap, with the photo's address", () => {
    const hero = { id: "h", type: "hero", data: { heading: "Hi" } } as unknown as Block;
    const text = { id: "t", type: "text", data: {} } as unknown as Block;
    const extras = editorExtras([hero, text], { lists: {}, media: {} } as unknown as RenderContext);
    expect(extras.get("h")).toBe(
      '<figure class="pw-noph" data-r="s:h.data.mediaId">Tap to choose a photo</figure>',
    );
    expect(extras.has("t")).toBe(false);
  });
});
