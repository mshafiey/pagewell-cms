import { describe, expect, it } from "vitest";
import { webhook, webhookOutbox } from "../../db/schema/index.js";
import type { OutgoingFetch } from "../../ports/fetch.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps } from "../content.test-utils.js";
import { createPage, transitionPage } from "../pages/pages.service.js";
import { createPost, transitionPost, updatePost } from "../posts/posts.service.js";
import { DUE_PER_RUN, publishDueContent } from "../publish-due.js";
import type { LiveEvent } from "../site-changed.js";
import { deliverWebhooks, registerWebhookOutbox, WEBHOOK_OUTBOX_MAX } from "./webhook.outbox.js";
import {
  getWebhook,
  removeWebhook,
  rotateWebhookSecret,
  setWebhook,
  webhookState,
} from "./webhook.service.js";

// The signed outgoing webhook (ADR 0063).

const owner = as("owner");
const HOOK = "https://receiver.example.com/hooks/pagewell";
const SITE = { origin: "https://site.example.com", itemBase: () => undefined };
const doc = { type: "doc" as const, content: [] };

type Sent = { url: string; body: string; headers: Record<string, string>; method?: string };

/** A receiver that answers every call with `status` and remembers what it got. */
function receiver(t: TestDeps, status = 200): Sent[] {
  const sent: Sent[] = [];
  const fake: OutgoingFetch = async (url, init) => {
    sent.push({ url: url.href, body: init.body ?? "", headers: init.headers, method: init.method });
    return new Response(null, { status, headers: status === 302 ? { location: "https://10.0.0.1/" } : {} });
  };
  t.deps.fetch = fake;
  return sent;
}

/** What the docs tell a receiver to do: check the time window, then the signature in constant time. */
async function verify(secret: string, header: string, body: string, nowSeconds: number) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(nowSeconds - t) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const mac = Uint8Array.from((parts.v1 ?? "").match(/../g) ?? [], (h) => Number.parseInt(h, 16));
  return crypto.subtle.verify("HMAC", key, mac, enc.encode(`${t}.${body}`));
}

async function publishedPost(t: TestDeps, slug = "kettle") {
  const post = await createPost(t.deps, owner, {
    translations: [{ locale: "en", title: "Kettle", slug, body: doc }],
  });
  await transitionPost(t.deps, owner, post.id, { to: "published" });
  return post;
}

const outbox = (t: TestDeps) => t.deps.db.select().from(webhookOutbox);

describe("webhook settings", () => {
  it("makes a secret, shows it once and keeps it only encrypted; the audit names the host only", async () => {
    const t = await contentTestDeps();
    const made = await setWebhook(t.deps, owner, HOOK);
    expect(made).toMatchObject({ url: HOOK, host: "receiver.example.com" });
    expect(made.secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [row] = await t.deps.db.select().from(webhook);
    expect(row?.secretEnc).toMatch(/^v1:/);
    expect(row?.secretEnc).not.toContain(made.secret);
    const shown = await getWebhook(t.deps, owner);
    expect(shown).toEqual({ url: HOOK, host: "receiver.example.com", updatedAt: expect.any(String) });
    expect(await webhookState(t.deps)).toEqual({ set: true, host: "receiver.example.com" });
    const [audit] = await auditRows(t, "webhook.set");
    expect(audit?.meta).toEqual({ host: "receiver.example.com" });
  });

  it("is for people with settings:manage only, never an AI client, and only for a public https address", async () => {
    const t = await contentTestDeps();
    await expect(setWebhook(t.deps, aiAs("owner"), HOOK)).rejects.toMatchObject({ code: "forbidden" });
    await expect(setWebhook(t.deps, as("editor"), HOOK)).rejects.toMatchObject({ code: "forbidden" });
    for (const bad of [
      "http://receiver.example.com/",
      "https://127.0.0.1/",
      "https://receiver.example.com:8443/",
    ])
      await expect(setWebhook(t.deps, owner, bad), bad).rejects.toMatchObject({ code: "validation" });
    await setWebhook(t.deps, owner, HOOK);
    await expect(rotateWebhookSecret(t.deps, aiAs("owner"))).rejects.toMatchObject({ code: "forbidden" });
    await expect(removeWebhook(t.deps, aiAs("owner"))).rejects.toMatchObject({ code: "forbidden" });
  });

  it("rotates the secret, and removing the webhook drops the waiting changes; both are audited", async () => {
    const t = await contentTestDeps();
    registerWebhookOutbox(t.deps);
    const first = await setWebhook(t.deps, owner, HOOK);
    const second = await rotateWebhookSecret(t.deps, owner);
    expect(second.secret).not.toBe(first.secret);
    await publishedPost(t);
    expect(await outbox(t)).toHaveLength(1);
    await removeWebhook(t.deps, owner);
    expect(await outbox(t)).toHaveLength(0);
    expect(await webhookState(t.deps)).toEqual({ set: false, host: null });
    expect(await auditRows(t, "webhook.rotate")).toHaveLength(1);
    expect(await auditRows(t, "webhook.remove")).toHaveLength(1);
  });
});

describe("webhook outbox and sending", () => {
  it("adds published, updated and unpublished changes without sending; nothing while no webhook is set", async () => {
    const t = await contentTestDeps();
    registerWebhookOutbox(t.deps);
    const sent = receiver(t);
    await publishedPost(t, "before");
    expect(await outbox(t)).toHaveLength(0);
    await setWebhook(t.deps, owner, HOOK);
    const post = await publishedPost(t);
    await updatePost(t.deps, owner, post.id, {
      translations: [{ locale: "en", title: "Kettle care", slug: "kettle", body: doc }],
    });
    await transitionPost(t.deps, owner, post.id, { to: "draft" });
    expect((await outbox(t)).map((r) => r.event)).toEqual(["published", "updated", "unpublished"]);
    expect(sent).toHaveLength(0);
  });

  it("sends a change signed over `t.body`, which a receiver can check, and then forgets it", async () => {
    const t = await contentTestDeps();
    registerWebhookOutbox(t.deps);
    const { secret } = await setWebhook(t.deps, owner, HOOK);
    const post = await publishedPost(t);
    const sent = receiver(t);
    expect(await deliverWebhooks(t.deps, SITE)).toBe(1);
    const [call] = sent;
    expect(call).toMatchObject({ url: HOOK, method: "POST" });
    expect(JSON.parse(call?.body ?? "")).toEqual({
      event: "published",
      type: "post",
      id: post.id,
      at: t.clock.now(),
      links: [{ locale: "en", url: "https://site.example.com/en/kettle/" }],
    });
    const header = call?.headers["pagewell-signature"] ?? "";
    const now = Math.floor(Date.parse(t.clock.now()) / 1000);
    expect(await verify(secret, header, call?.body ?? "", now)).toBe(true);
    expect(await verify(secret, header, `${call?.body} `, now)).toBe(false);
    expect(await verify(secret, header, call?.body ?? "", now + 301)).toBe(false);
    expect(await outbox(t)).toHaveLength(0);
    expect(JSON.stringify(t.logs)).not.toContain(secret);
  });

  it("tries a failed change again later, never follows a redirect, and drops it after five tries", async () => {
    const t = await contentTestDeps();
    registerWebhookOutbox(t.deps);
    const { secret } = await setWebhook(t.deps, owner, HOOK);
    await publishedPost(t);
    const sent = receiver(t, 302);
    for (let run = 0; run < 5; run++) {
      expect(await deliverWebhooks(t.deps, SITE)).toBe(0);
      // Not due again until its wait is over.
      await deliverWebhooks(t.deps, SITE);
      t.clock.advance(3 * 3600_000);
    }
    expect(sent.map((s) => s.url)).toEqual(Array(5).fill(HOOK));
    expect(await outbox(t)).toHaveLength(0);
    expect(JSON.stringify(t.logs)).toContain("webhook change dropped");
    expect(JSON.stringify(t.logs)).not.toContain(secret);
  });

  it("sends no address of an item that is not live, so a draft's new address never leaves the site", async () => {
    const t = await contentTestDeps();
    registerWebhookOutbox(t.deps);
    await setWebhook(t.deps, owner, HOOK);
    const post = await publishedPost(t);
    await transitionPost(t.deps, owner, post.id, { to: "draft" });
    await updatePost(t.deps, owner, post.id, {
      translations: [{ locale: "en", title: "Kettle", slug: "secret-plan", body: doc }],
    });
    const sent = receiver(t);
    expect(await deliverWebhooks(t.deps, SITE)).toBe(2);
    expect(sent.map((s) => JSON.parse(s.body))).toMatchObject([
      { event: "published", links: [] },
      { event: "unpublished", links: [] },
    ]);
    expect(sent.join()).not.toContain("secret-plan");
  });

  it("sends no addresses, and says so in the log, while the public site origin is unknown", async () => {
    const t = await contentTestDeps();
    registerWebhookOutbox(t.deps);
    await setWebhook(t.deps, owner, HOOK);
    await publishedPost(t);
    const sent = receiver(t);
    expect(await deliverWebhooks(t.deps, { ...SITE, origin: null })).toBe(1);
    expect(JSON.parse(sent[0]?.body ?? "")).toMatchObject({ event: "published", links: [] });
    expect(JSON.stringify(t.logs)).toContain("public site origin is not set");
  });

  it("adds a full scheduled run's changes with one query per event", async () => {
    const t = await contentTestDeps();
    registerWebhookOutbox(t.deps);
    await setWebhook(t.deps, owner, HOOK);
    const T0 = Date.parse(t.clock.now());
    const at = new Date(T0 + 3_600_000).toISOString();
    for (let i = 0; i < DUE_PER_RUN; i++) {
      const text = { locale: "en" as const, title: `P${i}`, slug: `p-${i}` };
      const post = await createPost(t.deps, owner, { translations: [{ ...text, body: doc }] });
      await transitionPost(t.deps, owner, post.id, { to: "scheduled", publishAt: at });
      const page = await createPage(t.deps, owner, {
        translations: [{ ...text, slug: `g-${i}`, blocks: [] }],
      });
      await transitionPage(t.deps, owner, page.id, { to: "scheduled", publishAt: at });
    }
    t.clock.set(new Date(T0 + 2 * 3_600_000).toISOString());
    t.queries.length = 0;
    expect(await publishDueContent(t.deps)).toBe(2 * DUE_PER_RUN);
    // One insert per event (posts, pages); the webhook check is part of it.
    expect(t.queries.filter((q) => q.includes("webhook"))).toHaveLength(2);
    expect(await outbox(t)).toHaveLength(2 * DUE_PER_RUN);
  });

  it(`keeps at most ${WEBHOOK_OUTBOX_MAX} waiting changes once a run starts, dropping the oldest`, async () => {
    const t = await contentTestDeps();
    registerWebhookOutbox(t.deps);
    await setWebhook(t.deps, owner, HOOK);
    const event = (id: string): LiveEvent => ({ type: "post", ids: [id], change: "updated", by: "system" });
    for (let i = 0; i < WEBHOOK_OUTBOX_MAX + 5; i++) await t.deps.hooks.emit("content:live", event(`p${i}`));
    receiver(t, 500);
    await deliverWebhooks(t.deps, SITE);
    const rows = await outbox(t);
    expect(rows).toHaveLength(WEBHOOK_OUTBOX_MAX);
    expect(rows.some((r) => r.targetId === "p0")).toBe(false);
    expect(rows.some((r) => r.targetId === `p${WEBHOOK_OUTBOX_MAX + 4}`)).toBe(true);
    expect(JSON.stringify(t.logs)).toContain('"count":5');
  });
});
