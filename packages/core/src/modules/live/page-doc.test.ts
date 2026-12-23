import type { RichTextNode } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { bodyMediaIds, pageBlocks } from "./page-doc.js";

const B = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const M1 = "01JC8X2ZQ3V5W7Y9A1B3C5D7M1";
const M2 = "01JC8X2ZQ3V5W7Y9A1B3C5D7M2";
const M3 = "01JC8X2ZQ3V5W7Y9A1B3C5D7M3";

describe("pageBlocks", () => {
  it("keeps valid, shown blocks and collects every photo they show", () => {
    const body = { type: "doc", content: [{ type: "image", attrs: { mediaId: M3, alt: "" } }] };
    const { blocks, mediaIds } = pageBlocks([
      { id: B, type: "hero", data: { heading: "Welcome", mediaId: M1 } },
      { id: B, type: "cards", data: { cards: [{ title: "One", body: "x", mediaId: M2 }] } },
      { id: B, type: "text-image", data: { body } },
    ]);
    expect(blocks.map((b) => b.type)).toEqual(["hero", "cards", "text-image"]);
    expect(mediaIds).toEqual([M1, M2, M3]);
  });

  it("leaves out hidden blocks, plugin blocks and blocks that fail the schema", () => {
    const { blocks, mediaIds } = pageBlocks([
      { id: B, type: "hero", hidden: true, data: { heading: "Hidden", mediaId: M1 } },
      { id: B, type: "shop:products", data: { heading: "Shop" } },
      { id: B, type: "hero", data: {} },
    ]);
    expect(blocks).toEqual([]);
    expect(mediaIds).toEqual([]);
  });

  it("keeps hidden blocks only for the editor, which brings them back", () => {
    const hidden = { id: B, type: "hero", hidden: true, data: { heading: "Hidden", mediaId: M1 } };
    const { blocks, mediaIds } = pageBlocks([hidden], { withHidden: true });
    expect(blocks).toMatchObject([{ type: "hero", hidden: true }]);
    expect(mediaIds).toEqual([M1]);
  });
});

describe("bodyMediaIds", () => {
  it("finds images at any depth of a rich-text body", () => {
    const nodes: RichTextNode[] = [
      { type: "paragraph", content: [{ type: "text", text: "a" }] },
      { type: "blockquote", content: [{ type: "image", attrs: { mediaId: M1 } }] },
    ];
    expect(bodyMediaIds(nodes)).toEqual([M1]);
    expect(bodyMediaIds()).toEqual([]);
  });
});
