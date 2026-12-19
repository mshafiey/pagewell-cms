import { beforeEach, describe, expect, it } from "vitest";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { readSiteVersion, registerSiteVersion } from "./site-version.js";

let t: TestDeps;
beforeEach(async () => {
  t = await createTestDeps();
  registerSiteVersion(t.deps);
});

describe("site version", () => {
  it("starts at 1 on a new site", async () => {
    expect(await readSiteVersion(t.deps)).toBe(1);
  });

  it("goes up once per publish or live change, with one query each", async () => {
    t.queries.length = 0;
    await t.deps.hooks.emit("content:afterPublish", { type: "post", id: "p", by: "u" });
    await t.deps.hooks.emit("site:changed", { area: "menu", by: "u" });
    expect(t.queries).toHaveLength(2);
    expect(await readSiteVersion(t.deps)).toBe(3);
  });

  it("does not change for a draft save", async () => {
    await t.deps.hooks.emit("content:afterChange", { type: "post", id: "p", by: "u" });
    expect(await readSiteVersion(t.deps)).toBe(1);
  });
});
