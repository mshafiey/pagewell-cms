import { getPost } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createPostDraft, definePlugin } from "./index.js";
import { aiAs, personAs, testPlugin } from "./testing.js";

// A plugin turns its own data into a core post draft (ADR 0047); its MCP tool makes drafts only.
const desk = definePlugin({
  id: "desk",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Desk", what: "Story ideas.", adds: "a draft tool.", icon: "edit" },
  permissions: [{ permission: "desk:edit_draft", roles: ["owner", "editor", "ai_assistant"] }],
  setup(ctx) {
    ctx.mcp.tool({
      name: "draft_story",
      description: "Makes a post draft from a story idea. A person publishes it.",
      input: z.strictObject({ title: z.string(), text: z.string() }),
      permission: "desk:edit_draft",
      handler: ({ title, text }, { deps, actor }) =>
        createPostDraft(deps, actor, { translations: [{ locale: "en", title, bodyText: text }] }),
    });
  },
});

describe("post drafts from a plugin's MCP tool", () => {
  it("make a core post draft the owner sees in the post list, never a live post", async () => {
    const t = await testPlugin(desk);
    await t.turnOn();
    const made = (await t.tool(
      "desk_draft_story",
      { title: "Market moves", text: "Two lines.\nOf text." },
      aiAs(),
    )) as {
      id: string;
    };
    const post = await getPost(t.deps, personAs("owner"), made.id);
    expect(post).toMatchObject({
      status: "draft",
      translations: [{ slug: "market-moves", title: "Market moves" }],
    });
  });
});
