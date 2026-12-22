import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog, formMessages } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { FORM_LIMIT_PER_HOUR, submitContact, submitNewsletter } from "./forms.service.js";
import { countNewMessages, deleteMessage, listMessages, updateMessageStatus } from "./messages.service.js";

let t: TestDeps;
const ed: Actor = { type: "user", userId: "u", role: "editor" };
const contact = (message: string, ip: string) =>
  submitContact(
    t.deps,
    { name: "Visitor", email: "visitor@example.com", message, locale: "en", captchaToken: "t" },
    { ip },
  );
const signup = (email: string, ip: string) =>
  submitNewsletter(t.deps, { email, locale: "fa", captchaToken: "t" }, { ip });

beforeEach(async () => {
  t = await createTestDeps();
});

describe("submitContact", () => {
  it("stores the message with a keyed IP hash, never the IP, in two queries", async () => {
    t.queries.length = 0;
    await contact("Hello there", "198.51.100.1");
    expect(t.queries).toHaveLength(2);
    const [row] = await t.deps.db.select().from(formMessages);
    expect(row).toMatchObject({ kind: "contact", status: "new", message: "Hello there", locale: "en" });
    expect(row?.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain("198.51.100.1");
  });

  it("refuses the sixth message in an hour from one sender, and takes it again an hour later", async () => {
    for (let i = 0; i < FORM_LIMIT_PER_HOUR; i++) await contact(`hello ${i}`, "198.51.100.2");
    await expect(contact("one more", "198.51.100.2")).rejects.toMatchObject({ code: "rate_limited" });
    await contact("other sender", "198.51.100.3");
    t.clock.advance(3_600_001);
    await contact("later", "198.51.100.2");
  });
});

describe("submitNewsletter", () => {
  it("stores every sign-up, also an address already there (the limit must not tell who is on the list)", async () => {
    await signup("ana@example.com", "198.51.100.1");
    await signup("ana@example.com", "198.51.100.2");
    const list = await listMessages(t.deps, ed, { kind: "newsletter" });
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      kind: "newsletter",
      email: "ana@example.com",
      status: "new",
      locale: "fa",
    });
  });

  it("counts senders of one IPv6 /64 as one", async () => {
    for (let i = 0; i < FORM_LIMIT_PER_HOUR; i++) await signup("same@example.com", `2001:db8:5:7::${i + 1}`);
    await expect(signup("new@example.com", "2001:db8:5:7::99")).rejects.toMatchObject({
      code: "rate_limited",
    });
  });

  it("stores nothing when the trap field is filled", async () => {
    await submitNewsletter(
      t.deps,
      { email: "bot@example.com", locale: "en", captchaToken: "t", website: "x" },
      { ip: "198.51.100.3" },
    );
    expect(await t.deps.db.select().from(formMessages)).toEqual([]);
  });

  it("shares the hourly limit with the contact form", async () => {
    const ip = "198.51.100.4";
    for (let i = 0; i < FORM_LIMIT_PER_HOUR; i++) await contact(`hello ${i}`, ip);
    await expect(signup("late@example.com", ip)).rejects.toThrow("Too many");
  });
});

describe("messages screen", () => {
  it("lists one kind, finds words, and filters new or done", async () => {
    await contact("Do you have a table for six?", "198.51.100.10");
    const found = await listMessages(t.deps, ed, { kind: "contact", q: "table for" });
    expect(found.map((m) => m.message)).toEqual(["Do you have a table for six?"]);
    expect(await listMessages(t.deps, ed, { kind: "contact", q: "100%_" })).toEqual([]);
    const id = found[0]?.id ?? "";
    await updateMessageStatus(t.deps, ed, id, "done");
    const done = await listMessages(t.deps, ed, { kind: "contact", status: "done" });
    expect(done.map((m) => m.id)).toEqual([id]);
    expect(await listMessages(t.deps, ed, { kind: "contact", status: "new" })).toEqual([]);
    await expect(updateMessageStatus(t.deps, ed, "nope", "done")).rejects.toThrow("not found");
  });

  it("counts the new messages of each kind", async () => {
    await contact("Do you have a table for six?", "198.51.100.10");
    await contact("And for eight?", "198.51.100.10");
    await signup("reader@example.com", "198.51.100.11");
    expect(await countNewMessages(t.deps, ed)).toEqual({ contact: 2, newsletter: 1 });
    const [m] = await listMessages(t.deps, ed, { kind: "newsletter" });
    await updateMessageStatus(t.deps, ed, m?.id ?? "", "done");
    expect(await countNewMessages(t.deps, ed)).toEqual({ contact: 2, newsletter: 0 });
  });

  it("deletes one message, audited without the visitor's words", async () => {
    await contact("Do you have a table for six?", "198.51.100.10");
    const [m] = await listMessages(t.deps, ed, { kind: "contact" });
    const id = m?.id ?? "";
    await updateMessageStatus(t.deps, ed, id, "done");
    await deleteMessage(t.deps, ed, id);
    expect(await listMessages(t.deps, ed, { kind: "contact" })).toEqual([]);
    const audit = await t.deps.db.select().from(auditLog).where(eq(auditLog.targetId, id));
    expect(audit.map((a) => a.action)).toEqual(["message.status", "message.delete"]);
    expect(audit[1]?.meta).toEqual({ kind: "contact" });
    expect(JSON.stringify(audit)).not.toMatch(/table for six|visitor@example/);
    await expect(deleteMessage(t.deps, ed, id)).rejects.toThrow("not found");
  });

  it("writes no audit row for a missing message", async () => {
    await expect(updateMessageStatus(t.deps, ed, "missing", "done")).rejects.toThrow("not found");
    expect(await t.deps.db.select().from(auditLog)).toEqual([]);
  });

  it("is closed to authors and the AI", async () => {
    const author: Actor = { type: "user", userId: "u", role: "author" };
    const ai: Actor = { type: "ai", userId: "u", role: "owner", clientId: "c" };
    await expect(listMessages(t.deps, author, { kind: "contact" })).rejects.toThrow();
    await expect(listMessages(t.deps, ai, { kind: "contact" })).rejects.toThrow();
    await expect(countNewMessages(t.deps, author)).rejects.toThrow();
    await expect(countNewMessages(t.deps, ai)).rejects.toThrow();
    await expect(deleteMessage(t.deps, ai, "x")).rejects.toThrow();
  });
});
