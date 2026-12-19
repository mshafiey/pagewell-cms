import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { listAudit, purgeOldAudit, recordAudit } from "./audit.service.js";

const USER_ID = "01J00000000000000000000001";
const admin: Actor = { type: "user", userId: USER_ID, role: "admin" };
const author: Actor = { type: "user", userId: USER_ID, role: "author" };
const ai: Actor = { type: "ai", userId: USER_ID, role: "owner", clientId: "client" };
const DAY = 86_400_000;

let t: TestDeps;
const rowsFor = (action: string) => t.deps.db.select().from(auditLog).where(eq(auditLog.action, action));

beforeEach(async () => {
  t = await createTestDeps();
});

describe("recordAudit", () => {
  it("stores a person's entry with its target and context", async () => {
    await recordAudit(t.deps, admin, {
      action: "post.update",
      targetType: "post",
      targetId: "p1",
      meta: { a: 1 },
    });
    expect((await rowsFor("post.update"))[0]).toMatchObject({
      actorType: "user",
      actorId: USER_ID,
      viaAi: false,
      targetId: "p1",
      meta: { a: 1 },
    });
  });

  it("marks an AI client's entry as via AI", async () => {
    await recordAudit(t.deps, ai, { action: "post.create" });
    expect((await rowsFor("post.create"))[0]).toMatchObject({ actorType: "ai", viaAi: true });
  });

  it("stores a system entry without an actor", async () => {
    await recordAudit(t.deps, null, { action: "audit.purge" });
    expect((await rowsFor("audit.purge"))[0]).toMatchObject({ actorType: "system", actorId: null });
  });

  it("cannot be changed afterwards", async () => {
    await recordAudit(t.deps, admin, { action: "post.update" });
    await expect(t.deps.db.update(auditLog).set({ action: "x.y" })).rejects.toThrow();
  });
});

describe("listAudit", () => {
  const addPageUpdates = async () => {
    for (let i = 0; i < 3; i++) {
      t.clock.advance(1000);
      await recordAudit(t.deps, admin, {
        action: "page.update",
        targetType: "page",
        targetId: `g${i}`,
        ipHash: "h",
      });
    }
  };

  it("needs audit:read", async () => {
    await expect(listAudit(t.deps, author, { limit: 5 })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses an AI client even for an owner", async () => {
    await expect(listAudit(t.deps, ai, { limit: 5 })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("pages newest first and never shows the IP hash", async () => {
    await addPageUpdates();
    const one = await listAudit(t.deps, admin, { limit: 2, action: "page.update" });
    expect(one.items.map((e) => e.targetId)).toEqual(["g2", "g1"]);
    expect(one.items[0]).not.toHaveProperty("ipHash");
    const two = await listAudit(t.deps, admin, {
      limit: 2,
      action: "page.update",
      cursor: one.nextCursor ?? "",
    });
    expect(two.items.map((e) => e.targetId)).toEqual(["g0"]);
    expect(two.nextCursor).toBeNull();
  });

  it("filters by target and by time", async () => {
    await addPageUpdates();
    const byTarget = await listAudit(t.deps, admin, { limit: 5, targetType: "page", targetId: "g1" });
    expect(byTarget.items).toHaveLength(1);
    const lastTwo = await listAudit(t.deps, admin, { limit: 5, from: "2026-01-01T00:00:02.000Z" });
    expect(lastTwo.items.map((e) => e.targetId)).toEqual(["g2", "g1"]);
  });

  it("runs one query per page", async () => {
    await addPageUpdates();
    t.queries.length = 0;
    await listAudit(t.deps, admin, { limit: 2 });
    expect(t.queries).toHaveLength(1);
  });
});

describe("purgeOldAudit", () => {
  // The retention trigger compares with the real time, so these tests use times around it.
  it("removes entries older than the retention and keeps newer ones", async () => {
    t.clock.set(new Date(Date.now() - 400 * DAY).toISOString());
    await recordAudit(t.deps, admin, { action: "old.entry" });
    t.clock.set(new Date(Date.now() - 10 * DAY).toISOString());
    await recordAudit(t.deps, admin, { action: "new.entry" });
    t.clock.set(new Date().toISOString());
    expect(await purgeOldAudit(t.deps)).toBe(1);
    expect(await rowsFor("old.entry")).toHaveLength(0);
    expect(await rowsFor("new.entry")).toHaveLength(1);
  });

  it("keeps an entry just over a year old, so the trigger never refuses the purge", async () => {
    t.clock.set(new Date(Date.now() - 366 * DAY - 3_600_000).toISOString());
    await recordAudit(t.deps, admin, { action: "edge.entry" });
    t.clock.set(new Date().toISOString());
    await expect(purgeOldAudit(t.deps)).resolves.toBe(0);
    expect(await rowsFor("edge.entry")).toHaveLength(1);
  });
});
