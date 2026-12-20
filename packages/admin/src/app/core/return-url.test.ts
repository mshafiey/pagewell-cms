import { describe, expect, it } from "vitest";
import { safeReturnUrl } from "./return-url";

describe("safeReturnUrl", () => {
  it("keeps the consent page with its request", () => {
    expect(safeReturnUrl("/oauth/authorize?client_id=a.b")).toBe("/oauth/authorize?client_id=a.b");
  });

  it("drops every other address", () => {
    for (const url of [
      "/pages",
      "//evil.test/oauth/authorize?x",
      "https://evil.test/",
      "/oauth/authorize",
      null,
    ]) {
      expect(safeReturnUrl(url)).toBeNull();
    }
  });
});
