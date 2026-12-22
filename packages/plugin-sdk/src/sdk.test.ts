import { parseBlocks } from "@pagewell/core";
import { SAMPLES } from "@pagewell/samples";
import { beforeEach, describe, expect, it } from "vitest";
import { faq } from "./faq-example.test-utils.js";
import { definePlugin } from "./index.js";
import { aiAs, type PluginTest, personAs, testPlugin } from "./testing.js";

const draft = { locale: "en", slug: "opening-hours", question: "When are you open?", answer: "Every day." };
const editor = personAs("editor");
const ID = "01J000000000000000000000B1";

describe("the example plugin", () => {
  let t: PluginTest;
  beforeEach(async () => {
    t = await testPlugin(faq);
    await t.turnOn();
  });

  it("adds a content type, a public route, admin routes, an MCP tool, a guide and a form", () => {
    expect(t.plugin.contentTypes.map((c) => c.id)).toEqual(["faq:question"]);
    expect(t.plugin.publicRoutes.map((r) => r.path)).toEqual(["/questions"]);
    expect(t.plugin.adminRoutes.map((r) => `${r.method} ${r.path}`)).toEqual([
      "GET /settings",
      "PUT /settings",
      "GET /screens/questions/items",
      "GET /screens/questions/items/:id",
      "POST /screens/questions/items",
      "POST /screens/questions/items/:id/publish",
      "POST /screens/questions/items/:id/unpublish",
      "GET /screens/questions/items/:id/revisions",
      "POST /screens/questions/items/:id/revisions/:revisionId/restore",
      "GET /screens/questions/trash",
      "POST /screens/questions/items/:id/trash",
      "POST /screens/questions/items/:id/restore",
      "DELETE /screens/questions/items/:id",
      "POST /questions/:id/publish",
      "GET /asked",
      "POST /themes/plain",
    ]);
    expect(t.plugin.themes.map((x) => x.id)).toEqual(["faq:plain"]);
    expect(t.plugin.publicForms.map((f) => f.name)).toEqual(["ask"]);
    expect(t.plugin.mcpTools.map((x) => x.name)).toEqual(["faq_create_question_draft"]);
    expect(t.plugin.guides.map((g) => g.id)).toEqual(["faq-writing"]);
    expect(t.plugin.blocks.map((b) => b.kind)).toEqual(["faq-ask-us"]);
  });

  it("gives each question a public page that shows only what visitors may see", async () => {
    const page = t.plugin.contentTypes[0]?.page;
    expect(page).toMatchObject({ base: "questions", sitemap: true, list: { perPage: 20 } });
    const item = {
      ...{ id: ID, locale: "en" as const, slug: "opening-hours", publishedAt: "2026-12-20T00:00:00.000Z" },
      data: { question: "When are you open?", answer: "Every day." },
    };
    const call = { item, locale: "en" as const, read: {} as never, settings: () => ({}) as never };
    expect(await page?.view(call)).toEqual({
      title: "When are you open?",
      description: "Every day.",
      data: { question: "When are you open?", answer: "Every day.", topic: undefined },
    });
    expect(page?.list?.title("fa")).toBe("پرسش‌ها");
  });

  it("a page block of the plugin passes the page check; one that does not fit its schema is refused", () => {
    const block = (data: Record<string, unknown>) => [{ id: ID, type: "faq-ask-us", data }];
    expect(parseBlocks(block({ heading: "Ask us" }), { strict: true }).ok).toBe(true);
    expect(parseBlocks(block({}), { strict: true }).ok).toBe(false);
  });

  it("the AI drafts a question; visitors see it only after a person publishes it", async () => {
    const made = (await t.tool("faq_create_question_draft", draft)) as { id: string; status: string };
    expect(made.status).toBe("draft");
    expect(await t.visit("/questions", { locale: "en" })).toEqual({ items: [] });
    await t.admin("POST", `/questions/${made.id}/publish`, { actor: editor });
    expect(await t.visit("/questions", { locale: "en" })).toEqual({
      items: [{ slug: "opening-hours", question: "When are you open?", answer: "Every day." }],
    });
  });

  it("the owner puts the plugin's theme in the site preview as one step", async () => {
    const done = (await t.admin("POST", "/themes/plain", { actor: personAs("owner") })) as { step: string };
    expect(done.step).toBeTruthy();
  });

  it("its weekly job removes visitors' questions older than 90 days", async () => {
    expect(t.plugin.jobs.map((j) => `${j.name} (${j.every})`)).toEqual(["faq: forget-old-questions (week)"]);
    await t.send("ask", { fields: { question: "Old one?" }, captchaToken: "x" });
    t.clock.advance(91 * 86_400_000);
    await t.send("ask", { fields: { question: "New one?" }, captchaToken: "x" });
    expect(await t.job("forget-old-questions")).toBe(1);
    const { items } = (await t.admin("GET", "/asked", { actor: editor })) as { items: { data: unknown }[] };
    expect(items.map((e) => e.data)).toEqual([{ question: "New one?" }]);
  });

  it("the owner shortens how long questions are kept, and the job follows the setting", async () => {
    const owner = personAs("owner");
    expect(await t.admin("GET", "/settings", { actor: owner })).toEqual({
      values: { keepAskedDays: 90, askFormOn: true },
    });
    await t.admin("PUT", "/settings", { actor: owner, body: { keepAskedDays: 30 } });
    await t.send("ask", { fields: { question: "Last month?" }, captchaToken: "x" });
    t.clock.advance(31 * 86_400_000);
    expect(await t.job("forget-old-questions")).toBe(1);
    await expect(
      t.admin("PUT", "/settings", { actor: owner, body: { keepAskedDays: 1 } }),
    ).rejects.toMatchObject({ code: "validation" });
    await expect(
      t.admin("PUT", "/settings", { actor: aiAs("owner"), body: { keepAskedDays: 60 } }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("a visitor asks a question; the editor reads it, plain text from the plugin's table", async () => {
    await t.send("ask", { fields: { question: "  Do you deliver?  " }, captchaToken: "x" });
    await expect(t.send("ask", { fields: { question: "" }, captchaToken: "x" })).rejects.toMatchObject({
      code: "validation",
    });
    const script = { question: "<script>alert(1)</script>" };
    await expect(t.send("ask", { fields: script, captchaToken: "x" })).rejects.toMatchObject({
      code: "validation",
    });
    const { items } = (await t.admin("GET", "/asked", { actor: editor })) as { items: { data: unknown }[] };
    expect(items.map((e) => e.data)).toEqual([{ question: "Do you deliver?" }]);
  });

  it("the owner closes the question form: visitors get a 404 until it opens again", async () => {
    const ask = () => t.send("ask", { fields: { question: "Open on Sunday?" }, captchaToken: "x" });
    await t.admin("PUT", "/settings", { actor: personAs("owner"), body: { askFormOn: false } });
    await expect(ask()).rejects.toMatchObject({ code: "not_found" });
    await t.admin("PUT", "/settings", { actor: personAs("owner"), body: { askFormOn: true } });
    await ask();
    const { items } = (await t.admin("GET", "/asked", { actor: editor })) as { items: unknown[] };
    expect(items).toHaveLength(1);
  });

  it("takes at most 3 questions an hour from one visitor", async () => {
    const ask = (ip?: string) => t.send("ask", { fields: { question: "Again?" }, captchaToken: "x" }, ip);
    for (let i = 0; i < 3; i++) await ask();
    await expect(ask()).rejects.toMatchObject({ code: "rate_limited" });
    await ask("203.0.113.9");
  });

  it("the AI cannot publish, even through the plugin's own route", async () => {
    const made = (await t.tool("faq_create_question_draft", draft)) as { id: string };
    const ai = aiAs("owner");
    await expect(t.admin("POST", `/questions/${made.id}/publish`, { actor: ai })).rejects.toMatchObject({
      code: "forbidden",
    });
    expect(await t.visit("/questions", { locale: "en" })).toEqual({ items: [] });
  });

  it("refuses tool input that does not fit the schema", async () => {
    await expect(t.tool("faq_create_question_draft", { ...draft, answer: "" })).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("a bad locale is a 404 for visitors", async () => {
    expect(await t.visit("/questions", { locale: "xx" })).toBeNull();
  });
});

describe("a plugin that is off", () => {
  it("has no routes, its tools refuse and its jobs do nothing", async () => {
    const t = await testPlugin(faq);
    await expect(t.visit("/questions", { locale: "en" })).rejects.toMatchObject({ code: "not_found" });
    await expect(t.tool("faq_create_question_draft", draft)).rejects.toThrow(/is off/);
    expect(await t.job("forget-old-questions")).toBe("off");
  });
});

describe("a plugin whose sample post takes a slug of a sample site", () => {
  it("does not install", async () => {
    const slug = SAMPLES.personal.posts[0]?.t.en.slug ?? "";
    const text = { title: "Mine", slug, summary: "Mine", body: { type: "doc" as const, content: [] } };
    const clash = definePlugin({
      ...{ id: "clash", version: "1.0.0", requires: "^0.1.0", plan: "free", permissions: [] },
      about: { name: "Clash", what: "A clash.", adds: "a post.", icon: "grid" },
      setup: (ctx) => ctx.samples.posts([{ key: "mine", daysAgo: 1, t: { en: text, fa: text, de: text } }]),
    });
    await expect(testPlugin(clash)).rejects.toThrow(`${slug} is used by another sample`);
  });
});
