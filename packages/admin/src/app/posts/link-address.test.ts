import { HrefSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { linkAddress } from "./link-address";

describe("the address of a link in a post", () => {
  it("keeps paths, phone numbers and web addresses, and adds a missing https://", () => {
    const typed = {
      "/about": "/about",
      "tel:+491234567": "tel:+491234567",
      " https://example.com/a_(b)?q=1#top ": "https://example.com/a_(b)?q=1#top",
      "http://example.com:8080/x": "http://example.com:8080/x",
      "example.com/shop": "https://example.com/shop",
    };
    for (const [raw, stored] of Object.entries(typed)) {
      expect(linkAddress(raw), raw).toBe(stored);
      expect(HrefSchema.safeParse(stored).success, stored).toBe(true);
    }
  });

  it("refuses scripts, other schemes, hidden hosts and what the server would refuse", () => {
    for (const raw of [
      "",
      "javascript:alert(1)",
      "data:text/html,x",
      "mailto:a@b.example",
      "//evil.example",
      "https://bank.example@evil.example",
      "http://localhost:3000",
      "https://1.2.3.4/",
      "https://example.com/a b",
      "#top",
      `https://example.com/${"a".repeat(2000)}`,
    ]) {
      expect(linkAddress(raw), raw).toBeNull();
    }
  });
});
