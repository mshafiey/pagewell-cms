import { describe, expect, it } from "vitest";
import {
  canGoUnder,
  itemsOf,
  type MenuRow,
  madeMain,
  movedDown,
  movedUp,
  pathsOf,
  putUnder,
  rowsOf,
  without,
} from "./menu-rows";

/** `A b c D`: A and D are main links, b and c are under A. */
const menu = (text: string): MenuRow[] =>
  text.split(" ").map((label) => ({
    label,
    target: { kind: "url", href: `/${label}/` },
    under: label !== label.toUpperCase(),
  }));
const shown = (rows: readonly MenuRow[] | null) =>
  rows?.map((r) => (r.under ? r.label.toLowerCase() : r.label.toUpperCase())).join(" ") ?? null;

describe("the links of a menu", () => {
  it("go to the server in two levels and come back the same", () => {
    const rows = menu("A b c D");
    expect(itemsOf(rows).map((i) => [i.label, i.children.map((c) => c.label)])).toEqual([
      ["A", ["b", "c"]],
      ["D", []],
    ]);
    expect(rowsOf(itemsOf(rows))).toEqual(rows);
  });

  it("move with the links under them", () => {
    expect(shown(movedUp(menu("A b D e"), 2))).toBe("D e A b");
    expect(shown(movedDown(menu("A b D e"), 0))).toBe("D e A b");
  });

  it("move from under one main link to under the next one", () => {
    expect(shown(movedDown(menu("A b D e"), 1))).toBe("A D b e");
    expect(shown(movedUp(menu("A b D e"), 3))).toBe("A b e D");
  });

  it("stop at both ends, and a link under the first one never goes above it", () => {
    expect(movedUp(menu("A b"), 0)).toBeNull();
    expect(movedUp(menu("A b"), 1)).toBeNull();
    expect(movedDown(menu("A b"), 0)).toBeNull();
    expect(movedDown(menu("A b"), 1)).toBeNull();
  });

  it("go under the one above only when nothing is under them, so there are never three levels", () => {
    const rows = menu("A B c D");
    expect([0, 1, 2, 3].map((i) => canGoUnder(rows, i))).toEqual([false, false, false, true]);
    expect(shown(putUnder(rows, 3))).toBe("A B c d");
  });

  it("become a main link after the group they were in", () => {
    expect(shown(madeMain(menu("A b c D"), 1))).toBe("A c B D");
  });

  it("go away with the links under them", () => {
    expect(shown(without(menu("A b c D"), 0))).toBe("D");
    expect(shown(without(menu("A b c D"), 1))).toBe("A c D");
  });

  it("know the place the server names in a problem", () => {
    expect(pathsOf(menu("A b c D"))).toEqual([
      "items.0",
      "items.0.children.0",
      "items.0.children.1",
      "items.1",
    ]);
  });
});
