import { describe, expect, it } from "vitest";
import { isPluginOn, mayHavePlugin } from "./state.js";

describe("isPluginOn", () => {
  it("counts on, trial and licensed as on", () => {
    const state = { a: "on", b: "trial", c: "licensed" } as const;
    expect(["a", "b", "c"].every((id) => isPluginOn(state, id))).toBe(true);
  });

  it("counts off and not listed as off", () => {
    expect(isPluginOn({ a: "off" }, "a")).toBe(false);
    expect(isPluginOn({}, "a")).toBe(false);
  });

  it("never reads an inherited key", () => {
    expect(isPluginOn({}, "constructor")).toBe(false);
  });
});

describe("mayHavePlugin", () => {
  it("allows every plugin when there is no list", () => {
    expect(mayHavePlugin(undefined, "analytics")).toBe(true);
  });

  it("allows only listed plugins when there is a list", () => {
    expect(mayHavePlugin(["analytics"], "analytics")).toBe(true);
    expect(mayHavePlugin([], "analytics")).toBe(false);
  });
});
