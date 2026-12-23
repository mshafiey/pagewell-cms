import { CreateRedirectInputSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { oldPath } from "./old-address";

describe("an old address", () => {
  it("is stored as the path of a visit, also from a full pasted address", () => {
    expect(oldPath(" /en/old-page ")).toBe("/en/old-page/");
    expect(oldPath("https://www.example.com/blog/trip/#top")).toBe("/blog/trip/");
    expect(oldPath("/old/list.html")).toBe("/old/list.html");
  });

  it("keeps the letters of its own script, as the server compares them", () => {
    const path = oldPath("https://example.com/fa/%D8%B3%D9%81%D8%B1");
    expect(path).toBe("/fa/سفر/");
    expect(CreateRedirectInputSchema.safeParse({ from: path, to: "/fa/" }).success).toBe(true);
  });

  it("is refused when no visit could match it", () => {
    for (const typed of ["", "old page", "//example.com/a", "/", "/index?p=12", "/%E0%A4%A"]) {
      expect(oldPath(typed)).toBeNull();
    }
  });
});
