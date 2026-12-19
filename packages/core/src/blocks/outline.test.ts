import type { Page } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { exampleBlocks } from "./guide.build.js";
import { pageOutline } from "./outline.js";

type Blocks = Page["translations"][number]["blocks"];
const page = (blocks: Blocks): Page =>
  ({
    id: "01JC00000000000000000000P1",
    status: "draft",
    isHome: false,
    updatedAt: "2026-11-26T10:00:00.000Z",
    translations: [{ locale: "en", title: "All blocks", slug: "all-blocks", blocks }],
  }) as Page;

describe("pageOutline", () => {
  it("one of every block (the guide's examples) is under 3.5 KB, against the full page", () => {
    const blocks = [...exampleBlocks().values()] as Blocks;
    expect(blocks.length).toBeGreaterThanOrEqual(41);
    const outline = pageOutline(page(blocks));
    expect(outline.translations[0]?.blocks).toHaveLength(blocks.length);
    expect(JSON.stringify(outline).length).toBeLessThan(3500);
    expect(JSON.stringify(page(blocks)).length).toBeGreaterThan(9000);
  });

  it("a block gives id, type, hidden and its first text, cut at 30 characters; no ids, links or options", () => {
    const long = "A heading that is much longer than forty characters in all";
    const blocks = [
      {
        id: "01JC00000000000000000000B1",
        type: "text-image",
        data: { mediaId: "01JC00000000000000000000M1", imageSide: "end", heading: long },
        hidden: true,
      },
      { id: "01JC00000000000000000000B2", type: "divider", data: {} },
    ] as unknown as Blocks;
    expect(pageOutline(page(blocks)).translations[0]?.blocks).toEqual([
      `01JC00000000000000000000B1 text-image [hidden]: ${long.slice(0, 30)}…`,
      "01JC00000000000000000000B2 divider",
    ]);
  });

  it("the cut never splits a flag, a joined emoji or a letter with marks", () => {
    const hero = (n: number, heading: string) => ({
      id: `01JC00000000000000000000B${n}`,
      type: "hero",
      data: { heading },
    });
    const letters = "abcdefghijklmnopqrstuvwxyza";
    const family = "👨‍👩‍👧";
    const blocks = [
      hero(1, `${letters}🇩🇪🇩🇪 rest`),
      hero(2, `${letters}ab${family}${family} rest`),
      hero(3, `${"کِ".repeat(30)}تاب`),
      hero(4, "short 🇩🇪"),
      hero(5, `${"a\u0301".repeat(20)}${"\u0301".repeat(400)}b`),
    ] as unknown as Blocks;
    const lines = pageOutline(page(blocks)).translations[0]?.blocks.map((line) => line.split(": ")[1]);
    expect(lines).toEqual([
      `${letters}🇩🇪🇩🇪 …`,
      `${letters}ab${family}…`,
      `${"کِ".repeat(30)}…`,
      "short 🇩🇪",
      `${"a\u0301".repeat(19)}…`,
    ]);
  });
});
