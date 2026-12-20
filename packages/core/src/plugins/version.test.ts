import { describe, expect, it } from "vitest";
import { CORE_VERSION, satisfiesCaret } from "./version.js";

describe("satisfiesCaret", () => {
  it.each([
    ["1.2.3", "^1.2.3", true],
    ["1.9.0", "^1.2.3", true],
    ["1.2.2", "^1.2.3", false],
    ["2.0.0", "^1.2.3", false],
    ["0.2.5", "^0.2.3", true],
    ["0.3.0", "^0.2.3", false],
    ["0.2.2", "^0.2.3", false],
    ["0.0.3", "^0.0.3", true],
    ["0.0.4", "^0.0.3", false],
    ["0.0.0", "^0.0.0", true],
  ])("%s against %s is %s", (version, range, expected) => {
    expect(satisfiesCaret(version, range)).toBe(expected);
  });

  it("the current core accepts a plugin written for it", () => {
    expect(satisfiesCaret(CORE_VERSION, `^${CORE_VERSION}`)).toBe(true);
  });
});
