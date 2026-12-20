import { parseBlocks } from "@pagewell/core";
import { beforeEach, describe, expect, it } from "vitest";
import { faq } from "./faq-example.test-utils.js";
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

  it("adds a content type, a public route, an admin route, an MCP tool and a guide", () => {
    expect(t.plugin.contentTypes.map((c) => c.id)).toEqual(["faq:question"]);
    expect(t.plugin.publicRoutes.map((r) => r.path)).toEqual(["/questions"]);
    expect(t.plugin.adminRoutes.map((r) => `${r.method} ${r.path}`)).toEqual([
      "POST /questions/:id/publish",
      "POST /themes/plain",
    ]);
    expect(t.plugin.themes.map((x) => x.id)).toEqual(["faq:plain"]);
    expect(t.plugin.mcpTools.map((x) => x.name)).toEqual(["faq_create_question_draft"]);
    expect(t.plugin.guides.map((g) => g.id)).toEqual(["faq-writing"]);
    expect(t.plugin.blocks.map((b) => b.kind)).toEqual(["faq-ask-us"]);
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

  it("runs its weekly job while on", async () => {
    expect(t.plugin.jobs.map((j) => `${j.name} (${j.every})`)).toEqual(["faq: weekly-note (week)"]);
    expect(await t.job("weekly-note")).toBe("noted");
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
    expect(await t.job("weekly-note")).toBe("off");
  });
});
