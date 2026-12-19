import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { createRedirect, deleteRedirect, listRedirects, updateRedirect } from "./redirects.service.js";

const USER = "01J00000000000000000000001";
let t: TestDeps;
const editor: Actor = { type: "user", userId: USER, role: "editor" };
const author: Actor = { type: "user", userId: USER, role: "author" };
const aiOwner: Actor = { type: "ai", userId: USER, role: "owner", clientId: "c" };
const make = (from: string, to: string, actor: Actor = editor) =>
  createRedirect(t.deps, actor, { from, to, status: 301 });
const audited = (action: string) => t.deps.db.select().from(auditLog).where(eq(auditLog.action, action));

beforeEach(async () => {
  t = await createTestDeps();
});

describe("redirects", () => {
  it("allows chains and refuses loops and a second redirect for one path", async () => {
    await make("/a", "/b");
    await make("/b", "/c");
    await expect(make("/c", "/a")).rejects.toMatchObject({ code: "conflict" });
    await expect(make("/b", "/x")).rejects.toMatchObject({ code: "conflict" });
    await expect(make("/z", "/a")).resolves.toBeTruthy();
  });

  it("refuses an edit that closes a loop or points at itself; audits update and delete", async () => {
    const first = await make("/a", "/b");
    const second = await make("/b", "/c");
    await expect(updateRedirect(t.deps, editor, second.id, { to: "/a" })).rejects.toMatchObject({
      code: "conflict",
    });
    await expect(updateRedirect(t.deps, editor, first.id, { to: "/a" })).rejects.toMatchObject({
      code: "validation",
    });
    expect(await updateRedirect(t.deps, editor, first.id, { status: 302 })).toMatchObject({ status: 302 });
    await deleteRedirect(t.deps, editor, first.id);
    expect((await audited("redirect.update")).length + (await audited("redirect.delete")).length).toBe(2);
    await expect(deleteRedirect(t.deps, editor, first.id)).rejects.toMatchObject({ code: "not_found" });
  });

  it("lists in pages with a cursor", async () => {
    await make("/1", "/x");
    await make("/2", "/x");
    await make("/3", "/x");
    const first = await listRedirects(t.deps, author, { limit: 2 });
    expect(first.items.map((r) => r.from)).toEqual(["/1", "/2"]);
    const rest = await listRedirects(t.deps, author, { limit: 2, cursor: first.nextCursor ?? "" });
    expect(rest).toMatchObject({ items: [{ from: "/3" }], nextCursor: null });
  });

  it("refuses an author and the AI, even for the owner", async () => {
    await expect(make("/ai", "/x", aiOwner)).rejects.toMatchObject({ code: "forbidden" });
    await expect(make("/au", "/x", author)).rejects.toMatchObject({ code: "forbidden" });
  });
});
