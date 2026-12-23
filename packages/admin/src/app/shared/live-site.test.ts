import { expect, it } from "vitest";
import { liveSiteUrl } from "./live-site";

it("the live website is on the admin's own origin", () => {
  expect(liveSiteUrl("/en/about/", "https://example.com")).toBe("https://example.com/en/about/");
});
