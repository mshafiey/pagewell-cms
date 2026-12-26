import type { Permission } from "@pagewell/schemas";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDeps } from "../testing/index.js";
import type { PluginAdminCounter, PluginContext } from "./contract.js";
import { COUNTER_TIMEOUT_MS, countWaiting } from "./counters.js";
import { withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

const page = { name: "orders", label: "Orders", icon: "tag", group: "content", script: "a.js" } as const;
const counter = (extra: Partial<PluginAdminCounter> = {}): PluginAdminCounter => ({
  ...{ name: "new", one: "new order", many: "new orders", page: "orders", permission: "posts:read" },
  count: () => 3,
  ...extra,
});
const shop = (id: string, ...counters: PluginAdminCounter[]) =>
  createPluginRegistry([
    withSetup(id, (ctx: PluginContext) => {
      // The page may come after the number that opens it.
      for (const c of counters) ctx.admin.counter(c);
      ctx.admin.page(page);
    }),
  ]);
const everything = () => true;

describe("numbers of an app on the first screen", () => {
  afterEach(() => vi.useRealTimers());

  it("say how many wait, with the word for one or for more, and open the app's page", async () => {
    const { deps } = await createTestDeps();
    const registry = shop("shopa", counter(), counter({ name: "late", count: async () => 1 }));
    expect(await countWaiting(registry, { shopa: "on" }, deps, everything)).toEqual([
      { path: "/apps/shopa/orders", icon: "tag", text: "3 new orders" },
      { path: "/apps/shopa/orders", icon: "tag", text: "1 new order" },
    ]);
  });

  it("show nothing at 0, for an app that is off, or without the permission, and then do not even count", async () => {
    const { deps } = await createTestDeps();
    const count = vi.fn(() => 0);
    const registry = shop("shopb", counter({ count }));
    expect(await countWaiting(registry, { shopb: "on" }, deps, everything)).toEqual([]);
    expect(count).toHaveBeenCalledTimes(1);
    expect(await countWaiting(registry, {}, deps, everything)).toEqual([]);
    const none = (p: Permission) => p !== "posts:read";
    expect(await countWaiting(registry, { shopb: "on" }, deps, none)).toEqual([]);
    expect(count).toHaveBeenCalledTimes(1);
  });

  it("leave out one that fails, hangs or is no number, and keep the others", async () => {
    const t = await createTestDeps();
    const registry = shop(
      "shopc",
      counter({ name: "broken", count: () => Promise.reject(new Error("no table")) }),
      counter({ name: "hangs", count: () => new Promise(() => {}) }),
      counter({ name: "good" }),
    );
    vi.useFakeTimers();
    const answer = countWaiting(registry, { shopc: "on" }, t.deps, everything);
    await vi.advanceTimersByTimeAsync(COUNTER_TIMEOUT_MS);
    expect((await answer).map((w) => w.text)).toEqual(["3 new orders"]);
    expect(t.logs.filter((l) => l.level === "error")).toHaveLength(2);
    vi.useRealTimers();
    const odd = shop("shopd", counter({ count: () => Number.NaN }));
    expect(await countWaiting(odd, { shopd: "on" }, t.deps, everything)).toEqual([]);
  });

  it("are refused at start with a page the app does not have, a fourth one, or empty words", () => {
    expect(() => shop("shope", counter({ page: "nowhere" }))).toThrow(/no admin page nowhere/);
    const four = ["a", "b", "c", "d"].map((name) => counter({ name }));
    expect(() => shop("shopf", ...four)).toThrow(/at most 3/);
    expect(() => shop("shopg", counter({ one: " " }))).toThrow(/invalid counter/);
    expect(() => shop("shoph", counter({ permission: "shop:none" as Permission }))).toThrow(/unknown/);
  });
});
