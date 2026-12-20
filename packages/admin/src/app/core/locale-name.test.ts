import { describe, expect, it } from "vitest";
import { localeName } from "./locale-name";

describe("localeName", () => {
  it("names a right-to-left and a left-to-right locale in the admin's language", () => {
    expect(localeName("fa", "en")).toBe("Persian");
    expect(localeName("de", "en")).toBe("German");
  });

  it("falls back to the code when it cannot name it", () => {
    expect(localeName("not a locale", "en")).toBe("not a locale");
  });
});
