import type { PagePart } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { pageSection } from "./section-source";

const [a, b, c] = ["01JC00000000000000000E7101", "01JC00000000000000000E7102", "01JC00000000000000000E7103"];
const blocks = (heading: string) => [
  { id: a, type: "hero", data: { heading }, hidden: true },
  { id: b, type: "newsletter", data: {} },
  { id: c, type: "list-prices", data: { listId: "01JC00000000000000000E7199" } },
];
const page = {
  translations: [
    { locale: "en", title: "Home", slug: "home", blocks: blocks("Hello") },
    { locale: "fa", title: "خانه", slug: "home", blocks: blocks("سلام") },
  ],
} as unknown as PagePart;
const P = "01JC00000000000000000E7100";

describe("a whole section (31.12)", () => {
  it("moves one place up or down, never past the ends", () => {
    const mid = pageSection(b, P, page, "en");
    expect(mid?.move(-1)).toEqual([{ op: "move_section", page: P, section: b, after: null }]);
    expect(mid?.move(1)).toEqual([{ op: "move_section", page: P, section: b, after: c }]);
    expect(pageSection(a, P, page, "en")?.move(-1)).toEqual([]);
    expect(pageSection(c, P, page, "en")).toMatchObject({
      first: false,
      last: true,
      listId: "01JC00000000000000000E7199",
    });
  });

  it("hides it from visitors in every language, and shows it again (32.13: no look of its own)", () => {
    const top = pageSection(a, P, page, "fa");
    expect(top?.hidden).toBe(true);
    expect(top?.setHidden(false)).toEqual([{ op: "set_section", page: P, section: a, path: "hidden" }]);
    expect(pageSection(b, P, page, "fa")?.setHidden(true)).toEqual([
      { op: "set_section", page: P, section: b, path: "hidden", value: true },
    ]);
  });

  it("copies with the words of each language, and a new one takes its place", () => {
    const top = pageSection(a, P, page, "en");
    const [copy] = top?.copy("01JC00000000000000000E7104") ?? [];
    expect(copy).toMatchObject({
      op: "add_section",
      after: a,
      data: { en: { heading: "Hello" }, fa: { heading: "سلام" } },
    });
    const next = { id: "01JC00000000000000000E7105", type: "newsletter", data: { en: {}, fa: {} } };
    expect(top?.replace(next)).toMatchObject([{ op: "add_section", hidden: true }, { op: "remove_section" }]);
    expect(copy).not.toHaveProperty("hidden");
  });
});
