import type { Menu } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { linksToPage, removeInOtherMenus } from "./menu-everywhere";

const to = (id: string) => ({ kind: "page" as const, id });
const link = (label: string, id: string, children: Menu["items"][number]["children"] = []) => ({
  label,
  target: to(id),
  children,
});

describe("a removed link to a page leaves every language's menu (31.24 M2)", () => {
  const items: Menu["items"] = [
    link("Home", "H"),
    link("درباره ما", "A", [{ label: "Team", target: to("A"), children: [] } as never]),
    link("تماس", "C"),
    link("درباره ما", "A"),
  ];

  it("finds every link to the page, the last first and a child before its parent", () => {
    expect(linksToPage(items, "A")).toEqual([[3], [1, 0], [1]]);
    expect(linksToPage(items, "X")).toEqual([]);
  });

  it("removes them in the other languages, both of two links with the same words too", () => {
    const changes = removeInOtherMenus("main", "A", [{ locale: "fa", items }]);
    expect(changes).toEqual([
      { op: "remove_menu_item", menu: "main", locale: "fa", at: [3] },
      { op: "remove_menu_item", menu: "main", locale: "fa", at: [1, 0] },
      { op: "remove_menu_item", menu: "main", locale: "fa", at: [1] },
    ]);
  });
});
