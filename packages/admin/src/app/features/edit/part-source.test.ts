import type { PagePart } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { partSource, type SourceContext } from "./part-source";

const S = "01JC00000000000000000E7301";
const block = (heading: string) => ({ id: S, type: "hero", data: { heading } });
const page = {
  translations: [
    { locale: "en", title: "About", slug: "about", blocks: [block("Hello")] },
    { locale: "fa", title: "درباره", slug: "about", blocks: [block("سلام")] },
  ],
} as unknown as PagePart;
const c = {
  preview: { page: "P", title: "About", sections: [], lists: [] },
  locale: "fa",
  main: "en",
} as SourceContext;

describe("partSource", () => {
  it("the dashed photo place of a section without a photo chooses its photo in every language", () => {
    const photo = partSource(`s:${S}.data.mediaId`, page, c).photo;
    expect(photo?.id).toBe("");
    expect(photo?.set("01JC00000000000000000E7302")).toEqual([
      {
        op: "set_section",
        page: "P",
        section: S,
        path: "data.mediaId",
        value: "01JC00000000000000000E7302",
      },
    ]);
  });
});
