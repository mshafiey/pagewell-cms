import { expect, it } from "vitest";
import { liveSiteUrl, siteOrigin } from "./live-site";

it("the page names the website when the admin has an address of its own", () => {
  const page = (content: string | null) =>
    ({ querySelector: () => (content === null ? null : { content }) }) as unknown as Document;
  expect(siteOrigin(page("https://example.com"))).toBe("https://example.com");
});

it("makes an address of the live website", () => {
  expect(liveSiteUrl("/en/about/", "https://example.com")).toBe("https://example.com/en/about/");
});
