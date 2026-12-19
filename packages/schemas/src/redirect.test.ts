import { describe, expect, it } from "vitest";
import { CreateRedirectInputSchema } from "./redirect.js";

describe("CreateRedirectInputSchema", () => {
  it("accepts a site path and defaults to a permanent redirect", () => {
    expect(CreateRedirectInputSchema.parse({ from: "/old", to: "/new" }).status).toBe(301);
  });

  it.each([
    ["an external target (open redirect)", { from: "/old", to: "https://evil.example" }],
    ["a protocol-relative target", { from: "/old", to: "//evil.example" }],
    ["a reserved path", { from: "/api/posts", to: "/new" }],
    ["a built asset path", { from: "/_assets/app.js", to: "/new" }],
    ["a redirect to itself", { from: "/same", to: "/same" }],
    ["another status", { from: "/old", to: "/new", status: 307 }],
  ])("rejects %s", (_, input) => {
    expect(CreateRedirectInputSchema.safeParse(input).success).toBe(false);
  });
});
