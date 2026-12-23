import { describe, expect, it } from "vitest";
import { checkRegion, regionHere } from "./region.js";

describe("the region of a site", () => {
  it("is the one near this computer", () => {
    expect(regionHere("Europe/Berlin")).toBe("weur");
    expect(regionHere("Australia/Sydney")).toBe("oc");
    expect(regionHere("UTC")).toBeUndefined();
  });

  it("is a name that Cloudflare knows", () => {
    expect(() => checkRegion("weur")).not.toThrow();
    expect(() => checkRegion("europe")).toThrow("A region is one of: weur");
  });
});
