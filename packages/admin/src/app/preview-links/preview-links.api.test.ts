import { describe, expect, it } from "vitest";
import { keepLocale } from "./preview-links.api";

describe("the language of a new preview link", () => {
  it("keeps the person's choice while it is still offered", () => {
    expect(keepLocale(["en", "fa"], "fa")).toBe("fa");
  });

  it("follows the draft when it was saved in another language", () => {
    // The draft moved from "en" to "fa": a link in "en" would be refused.
    expect(keepLocale(["fa"], "en")).toBe("fa");
    expect(keepLocale(["en", "fa"], "")).toBe("en");
    expect(keepLocale([], "en")).toBe("");
  });
});
