import type { Role } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog, settings } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { DEFAULT_BRAND, DEFAULT_SETTINGS } from "./settings.defaults.js";
import { getSettings, SETTINGS_CACHE_KEY, updateSettings } from "./settings.service.js";

const USER_ID = "01J00000000000000000000001";
const as = (role: Role): Actor => ({ type: "user", userId: USER_ID, role });
const ai: Actor = { type: "ai", userId: USER_ID, role: "owner", clientId: "client" };
const owner = as("owner");

let t: TestDeps;
beforeEach(async () => {
  t = await createTestDeps();
});

describe("getSettings", () => {
  it("returns the defaults on a new site without writing the cache", async () => {
    const { settings: current, version } = await getSettings(t.deps);
    expect(current).toEqual(DEFAULT_SETTINGS);
    expect(version).toBe("default");
    expect(t.kv.stats.writes).toBe(0);
  });

  it("reads the database when the cache is empty or holds garbage", async () => {
    await updateSettings(t.deps, owner, { featureFlags: { comments: true } });
    await t.kv.put(SETTINGS_CACHE_KEY, "{not json");
    expect((await getSettings(t.deps)).settings.featureFlags).toEqual({ comments: true });
    await t.kv.delete(SETTINGS_CACHE_KEY);
    expect((await getSettings(t.deps)).settings.featureFlags).toEqual({ comments: true });
  });

  it("runs no query when the cache holds the settings", async () => {
    await updateSettings(t.deps, owner, { featureFlags: { comments: true } });
    t.queries.length = 0;
    expect((await getSettings(t.deps)).settings.featureFlags).toEqual({ comments: true });
    expect(t.queries).toHaveLength(0);
  });
});

describe("updateSettings", () => {
  it("saves one key with an audit row, writes the cache once with a TTL", async () => {
    const saved = await updateSettings(t.deps, owner, { featureFlags: { comments: true } });
    expect(saved.version).toBe(t.clock.now());
    const [row] = await t.deps.db.select().from(auditLog).where(eq(auditLog.action, "settings.update"));
    expect(row).toMatchObject({ actorId: USER_ID, targetType: "settings", meta: { keys: ["featureFlags"] } });
    expect(t.kv.stats.writes).toBe(1);
    expect(t.kv.data.get(SETTINGS_CACHE_KEY)?.expiresAt).toBe(Date.parse(t.clock.now()) + 3_600_000);
  });

  it("reads once, then writes the change and its audit row in one batch", async () => {
    t.queries.length = 0;
    await updateSettings(t.deps, owner, { featureFlags: { comments: true } });
    expect(t.queries).toHaveLength(3);
  });

  it("does nothing when the values are unchanged: one query, no write, no audit", async () => {
    await updateSettings(t.deps, owner, { featureFlags: { comments: true } });
    t.queries.length = 0;
    await updateSettings(t.deps, owner, { featureFlags: { comments: true } });
    expect(t.queries).toHaveLength(1);
    expect(t.kv.stats.writes).toBe(1);
    expect(await t.deps.db.select().from(auditLog)).toHaveLength(1);
  });

  it("still saves when the cache fails", async () => {
    const kv = {
      get: async () => null,
      put: () => Promise.reject(new Error("down")),
      delete: async () => {},
    };
    await updateSettings({ ...t.deps, kv }, owner, { featureFlags: { newsletter: true } });
    expect((await getSettings(t.deps)).settings.featureFlags).toEqual({ newsletter: true });
    expect(t.logs.some((e) => e.record.message === "settings.cache_write_failed")).toBe(true);
  });

  it("checks cross-field rules on the merged settings", async () => {
    const [first, second] = ["en", "fa"] as const;
    await expect(updateSettings(t.deps, owner, { defaultLocale: second })).rejects.toMatchObject({
      code: "validation",
      fields: { defaultLocale: expect.any(Array) },
    });
    const ok = await updateSettings(t.deps, owner, { locales: [first, second], defaultLocale: second });
    expect(ok.settings.defaultLocale).toBe(second);
    await expect(updateSettings(t.deps, owner, { locales: [first] })).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("refuses a colour that could break out of CSS", async () => {
    const look = { ...DEFAULT_BRAND.look, accent: "red;}body{display:none" };
    await expect(updateSettings(t.deps, owner, { brand: { look } })).rejects.toMatchObject({
      code: "validation",
    });
    expect(await t.deps.db.select().from(settings)).toHaveLength(0);
  });

  it("emits site:changed once per real change", async () => {
    const seen: string[] = [];
    t.deps.hooks.on("site:changed", (e) => void seen.push(e.area));
    await updateSettings(t.deps, owner, { featureFlags: { comments: false } });
    await updateSettings(t.deps, owner, { featureFlags: { comments: false } });
    expect(seen).toEqual(["settings"]);
  });
});

describe("updateSettings rights", () => {
  const change = { featureFlags: { comments: true } };

  it.each(["editor", "author"] as const)("refuses an %s", async (role) => {
    await expect(updateSettings(t.deps, as(role), change)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses an AI client acting for the owner, and writes nothing", async () => {
    await expect(updateSettings(t.deps, ai, change)).rejects.toMatchObject({ code: "forbidden" });
    expect(await t.deps.db.select().from(settings)).toHaveLength(0);
  });

  it("lets an admin change plugin states", async () => {
    const ok = await updateSettings(t.deps, as("admin"), { plugins: { analytics: "on" } });
    expect(ok.settings.plugins).toEqual({ analytics: "on" });
  });
});

describe("updateSettings input", () => {
  it("refuses a key the settings do not know, even from a caller that skipped the route schema", async () => {
    const input = { featureFlags: {}, unknownKey: 1 } as Parameters<typeof updateSettings>[2];
    await expect(updateSettings(t.deps, owner, input)).rejects.toMatchObject({ code: "validation" });
    expect(await t.deps.db.select().from(settings)).toHaveLength(0);
  });
});
