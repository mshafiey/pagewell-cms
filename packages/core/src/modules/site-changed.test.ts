import { describe, expect, it } from "vitest";
import type { Actor } from "../actor.js";
import { createHooks } from "../hooks.js";
import { createLogger } from "../logger.js";
import { memoryLogSink } from "../ports/index.js";
import { emitSiteChanged, requireHumanPermission } from "./site-changed.js";

const USER_ID = "01J00000000000000000000001";
const owner: Actor = { type: "user", userId: USER_ID, role: "owner" };

describe("requireHumanPermission", () => {
  it("lets a person with the permission through", () => {
    expect(() => requireHumanPermission(owner, "settings:manage")).not.toThrow();
  });

  it("refuses a person without the permission", () => {
    const author: Actor = { type: "user", userId: USER_ID, role: "author" };
    expect(() => requireHumanPermission(author, "settings:manage")).toThrow(/permission/);
  });

  it("refuses an AI client even when its role has the permission", () => {
    const ai: Actor = { type: "ai", userId: USER_ID, role: "owner", clientId: "client" };
    expect(() => requireHumanPermission(ai, "posts:delete")).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
  });
});

describe("emitSiteChanged", () => {
  it("emits the area and who changed it", async () => {
    const hooks = createHooks(createLogger("t", memoryLogSink().sink));
    const seen: unknown[] = [];
    hooks.on("site:changed", (e) => void seen.push(e));
    await emitSiteChanged({ hooks }, "settings", owner);
    expect(seen).toEqual([{ area: "settings", by: USER_ID }]);
  });
});
