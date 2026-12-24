import { describe, expect, it } from "vitest";
import { counterOf, counterSettings } from "./visitor-statistics.logic";

describe("the visitor statistics card", () => {
  it("shows the chosen service with its id, and Cloudflare while nothing is chosen", () => {
    expect(counterOf({ provider: "ga4", measurementId: "G-ABC123", token: "x" })).toEqual({
      service: "ga4",
      value: "G-ABC123",
    });
    expect(counterOf({ provider: "none" })).toEqual({ service: "cloudflare", value: "" });
  });

  it("saves the id under its service and keeps the id of the other one", () => {
    expect(counterSettings({ token: "abc" }, { service: "ga4", value: " G-ABC123 " })).toEqual({
      token: "abc",
      provider: "ga4",
      measurementId: "G-ABC123",
    });
  });

  it("counts nobody when the field is emptied", () => {
    expect(
      counterSettings({ provider: "cloudflare", token: "abc" }, { service: "cloudflare", value: "" }),
    ).toEqual({ provider: "none" });
  });
});
