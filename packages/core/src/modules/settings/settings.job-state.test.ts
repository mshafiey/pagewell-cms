import { beforeEach, describe, expect, it } from "vitest";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { loadStoredSettings } from "./settings.load.js";
import { jobStateStatement, readSettingValue, upsertSettingsStatement } from "./settings.repo.js";

let t: TestDeps;
beforeEach(async () => {
  t = await createTestDeps();
});

describe("job state", () => {
  it("is stored under its own key and read back alone", async () => {
    expect(await readSettingValue(t.deps.db, "someJob")).toBeNull();
    await jobStateStatement(t.deps.db, "someJob", { done: 1 });
    await jobStateStatement(t.deps.db, "someJob", { done: 2 });
    expect(await readSettingValue(t.deps.db, "someJob")).toEqual({ done: 2 });
  });

  it("never changes the settings or their version (a cache key)", async () => {
    await upsertSettingsStatement(t.deps.db, [["featureFlags", { comments: true }]], t.clock.now(), "u");
    const before = await loadStoredSettings(t.deps);
    await jobStateStatement(t.deps.db, "someJob", { done: 1 });
    expect(await loadStoredSettings(t.deps)).toEqual(before);
  });
});
