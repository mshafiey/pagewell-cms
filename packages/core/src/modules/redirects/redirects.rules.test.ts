import { describe, expect, it } from "vitest";
import { createsLoop } from "./redirects.rules.js";

const map = (pairs: [string, string][]) => new Map(pairs);

describe("createsLoop", () => {
  it("allows a new path and a chain", () => {
    expect(createsLoop(map([]), "/a", "/b")).toBe(false);
    expect(createsLoop(map([["/b", "/c"]]), "/a", "/b")).toBe(false);
  });

  it("finds a direct loop", () => {
    expect(createsLoop(map([["/b", "/a"]]), "/a", "/b")).toBe(true);
  });

  it("finds a loop through a long chain", () => {
    const chain = map([
      ["/b", "/c"],
      ["/c", "/d"],
      ["/d", "/a"],
    ]);
    expect(createsLoop(chain, "/a", "/b")).toBe(true);
  });

  it("uses the new target when `from` is edited", () => {
    // /a → /b exists; pointing /a at /c is fine, even though /b → /a
    expect(createsLoop(map([["/a", "/b"]]), "/a", "/c")).toBe(false);
    expect(
      createsLoop(
        map([
          ["/a", "/z"],
          ["/b", "/a"],
        ]),
        "/a",
        "/b",
      ),
    ).toBe(true);
  });
});
