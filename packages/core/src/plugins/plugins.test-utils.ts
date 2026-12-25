import type { Actor } from "../actor.js";
import { updateSettings } from "../modules/settings/settings.service.js";
import type { TestDeps } from "../testing/index.js";
import { definePlugin, type PluginContext, type PluginDefinition } from "./contract.js";

// Test-only helpers for the plugin registry tests.

export const USER = "01JC00000000000000000000U1";
export const owner: Actor = { type: "user", userId: USER, role: "owner" };
export const editor: Actor = { type: "user", userId: USER, role: "editor" };
export const author: Actor = { type: "user", userId: USER, role: "author" };
export const ai: Actor = { type: "ai", userId: USER, role: "editor", clientId: "c" };

export const anything = { safeParse: (data: unknown) => ({ success: true as const, data }) };
export const titled = {
  safeParse: (v: unknown) =>
    typeof (v as { title?: unknown })?.title === "string"
      ? { success: true as const, data: v as { title: string } }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};

/** A tiny plugin that uses every part of the contract. `seen` records what its hook got. */
export function tiny(id: string, seen: string[] = []): PluginDefinition {
  return definePlugin({
    id,
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Tiny", what: "A tiny test app.", adds: "nothing.", icon: "grid" },
    permissions: [
      { permission: `${id}:read`, roles: ["editor", "ai_assistant"] },
      { permission: `${id}:edit_draft`, roles: ["editor", "ai_assistant"] },
      { permission: `${id}:publish`, roles: ["editor"] },
    ],
    settings: anything,
    setup(ctx) {
      ctx.hooks.on("content:afterChange", (event) => void seen.push(event.id));
      ctx.routes.admin({
        method: "GET",
        path: "/things/:id",
        permission: `${id}:read`,
        handler: async ({ params }) => ({ id: params.id }),
      });
      ctx.routes.admin({
        method: "POST",
        path: "/things",
        permission: `${id}:read`,
        input: titled,
        handler: async ({ input }) => ({ made: input.title }),
      });
      ctx.routes.public({ path: "/things", handler: async () => [] });
      ctx.contentTypes.register({
        name: "thing",
        label: "Things",
        fields: titled,
        edit: `${id}:edit_draft`,
        publish: `${id}:publish`,
      });
      ctx.mcp.tool({
        name: "draft_thing",
        description: "Creates a draft thing",
        input: titled,
        permission: `${id}:read`,
        handler: async (input) => ({ made: input.title }),
      });
      ctx.guides.add({ id: `${id}-howto`, title: "How to", when: "Always.", text: "Text." });
      ctx.admin.page({ name: "tiny", label: "Tiny", icon: "list", group: "content", script: "tiny.js" });
    },
  });
}

/** A valid plugin without permissions whose `setup` is the given function. */
export const withSetup = (id: string, setup: (ctx: PluginContext) => void): PluginDefinition => ({
  ...tiny(id),
  permissions: [],
  setup,
});

/** Turns plugins on the way an owner does: through the settings. */
export const turnOn = (t: TestDeps, ...ids: string[]) =>
  updateSettings(t.deps, owner, { plugins: Object.fromEntries(ids.map((id) => [id, "on" as const])) });
