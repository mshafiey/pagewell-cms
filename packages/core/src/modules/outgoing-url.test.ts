import { describe, expect, it } from "vitest";
import { safePublicUrl } from "./outgoing-url.js";

// The server sends requests only to https addresses of named hosts (no machine's address).
describe("safePublicUrl", () => {
  it("takes an https address of a named host", () => {
    expect(safePublicUrl("https://photos.example.com/me.jpg?x=1")?.hostname).toBe("photos.example.com");
  });

  it("refuses http, IP numbers in any form, local names, ports, user info and junk", () => {
    for (const bad of [
      "http://example.com/a.jpg",
      "https://127.0.0.1/a.jpg",
      "https://127.1/a.jpg",
      "https://2130706433/a.jpg",
      "https://0x7f.0.0.1/a.jpg",
      "https://10.0.0.8/hook",
      "https://192.168.1.1/hook",
      "https://169.254.169.254/latest",
      "https://[::1]/a.jpg",
      "https://[fe80::1]/hook",
      "https://[::ffff:127.0.0.1]/hook",
      "https://localhost/a.jpg",
      "https://localhost./a.jpg",
      "https://app.localhost/hook",
      "https://printer.local/a.jpg",
      "https://db.internal/hook",
      "https://intranet/a.jpg",
      "https://example.com:8443/a.jpg",
      "https://example.com:443x/a.jpg",
      "https://me:pw@example.com/a.jpg",
      "file:///etc/passwd",
      "not a url",
    ])
      expect(safePublicUrl(bad), bad).toBeNull();
  });
});
