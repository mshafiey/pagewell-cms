import type { Block, SiteDataList } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { sectionsData, withOwnFields } from "./sections.js";

const list: SiteDataList = {
  id: "L1",
  type: "prices",
  name: "Bread",
  entries: [{ id: "e1", name: "Barbari" }],
};
const src = {
  media: { M1: { url: "/media/a.webp", alt: "Oven", width: 800, height: 600 } },
  lists: { L1: list },
  richText: () => "<p>made by the server</p>",
};
const doc = { type: "doc", content: [{ type: "paragraph" }] };
const block = (type: string, data: object, more?: object) =>
  ({ id: `b-${type}`, type, data, ...more }) as unknown as Block;

describe("sectionsData", () => {
  it("keeps the fields, drops the look, names the kind", () => {
    const [s] = sectionsData(
      [block("cta", { title: "Hi", button: { label: "Go" } }, { background: "dark" })],
      src,
    );
    expect(s).toEqual({ id: "b-cta", kind: "cta", title: "Hi", button: { label: "Go" } });
  });

  it("turns rich text into a server-made Html field", () => {
    const [s] = sectionsData([block("side-text", { heading: "H", body: doc })], src);
    expect(s).toMatchObject({ bodyHtml: "<p>made by the server</p>" });
    expect(s).not.toHaveProperty("body");
  });

  it("drops any field that already ends in Html (red line 3)", () => {
    const [s] = sectionsData(
      [block("cta", { title: "x", evilHtml: "<script>1</script>", items: [{ aHtml: "<b>" }] })],
      src,
    );
    expect(JSON.stringify(s)).not.toContain("<script>");
    expect(JSON.stringify(s)).not.toContain("aHtml");
  });

  it("adds the photo of a photo id, nested too", () => {
    const [s] = sectionsData(
      [
        block("cards", {
          cards: [
            { title: "A", mediaId: "M1" },
            { title: "B", mediaId: "gone" },
          ],
        }),
      ],
      src,
    );
    expect(s?.cards).toEqual([
      { title: "A", mediaId: "M1", photo: { url: "/media/a.webp", alt: "Oven", width: 800, height: 600 } },
      { title: "B", mediaId: "gone" },
    ]);
  });

  it("adds the list a section shows", () => {
    const [s] = sectionsData([block("list-prices", { listId: "L1" })], src);
    expect(s?.list).toEqual(list);
  });

  it("leaves hidden sections out", () => {
    expect(sectionsData([block("cta", { title: "x" }, { hidden: true })], src)).toEqual([]);
  });

  it("gives a one-per-line field as Lines and the compare cells as Cells", () => {
    const [plans] = sectionsData(
      [block("plans", { items: [{ name: "A", price: "1", features: "Fast\n\n Small " }] })],
      src,
    );
    expect((plans?.items as Record<string, unknown>[] | undefined)?.[0]?.featuresLines).toEqual([
      "Fast",
      "Small",
    ]);
    const [compare] = sectionsData(
      [block("compare", { columns: "Free | Pro", items: [{ label: "Pages", values: "5|∞" }] })],
      src,
    );
    expect(compare?.columnsCells).toEqual(["Free", "Pro"]);
    expect((compare?.items as Record<string, unknown>[] | undefined)?.[0]?.valuesCells).toEqual(["5", "∞"]);
  });

  it("gives each item the fields around it that it lacks, empty", () => {
    const section = {
      note: "Section",
      photo: { url: "/media/a.webp" },
      items: [{ title: "A" }, { note: "Own" }],
    };
    withOwnFields(section);
    expect(section.items).toEqual([
      { title: "A", note: "", photo: "", items: "" },
      { note: "Own", photo: "", items: "" },
    ]);
  });
});
