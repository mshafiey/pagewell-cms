import { describe, expect, it } from "vitest";
import { linkToken } from "./link-token";

describe("linkToken", () => {
  it("reads the token from the fragment", () => {
    const token = "A".repeat(43);
    expect(linkToken(`#token=${token}`)).toBe(token);
  });

  it("is null for a missing or malformed token", () => {
    expect(linkToken("")).toBeNull();
    expect(linkToken("#token=short")).toBeNull();
    expect(linkToken(`#token=${"A".repeat(40)}<script>`)).toBeNull();
  });
});
