import { describe, expect, it } from "vitest";
import { checkParent } from "./taxonomy.rules.js";

const tree = [
  { id: "a", parentId: null },
  { id: "b", parentId: "a" },
  { id: "c", parentId: "b" },
  { id: "x", parentId: null },
];

describe("checkParent", () => {
  it("allows a root and a parent with room", () => {
    expect(checkParent(tree, null, null)).toBeNull();
    expect(checkParent(tree, null, "b")).toBeNull(); // new child at level 3
  });

  it("refuses a new category below level 3", () => {
    expect(checkParent(tree, null, "c")).toMatch(/3 levels/);
  });

  it("counts the moved subtree: a↔x would reach 4 levels", () => {
    expect(checkParent(tree, "a", "x")).toMatch(/3 levels/); // x → a → b → c
    expect(checkParent(tree, "c", "x")).toBeNull();
  });

  it("refuses a move under itself or its own child", () => {
    expect(checkParent(tree, "a", "a")).toMatch(/itself/);
    expect(checkParent(tree, "a", "c")).toMatch(/itself/);
  });

  it("refuses an unknown parent", () => {
    expect(checkParent(tree, null, "zzz")).toMatch(/not found/);
  });
});
