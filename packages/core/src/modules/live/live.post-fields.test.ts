import type { RichTextDoc } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { postPluginFields } from "../../db/schema/index.js";
import type { PluginContext } from "../../plugins/contract.js";
import { withSetup } from "../../plugins/plugins.test-utils.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import { as, contentTestDeps } from "../content.test-utils.js";
import { savePostPluginFields } from "../posts/post-fields.service.js";
import { createPost, transitionPost, trashPost } from "../posts/posts.service.js";
import { getSettings, updateSettings } from "../settings/settings.service.js";
import { listLivePostFields } from "./live.post-fields.js";

// Plugin fields on public pages: only of a live post, only from plugins that are on, parsed again.

const noteSchema = {
  safeParse: (v: unknown) => {
    const note = (v as { note?: unknown } | null)?.note;
    return typeof note === "string"
      ? { success: true as const, data: { note } }
      : { success: false as const, error: { issues: [{ path: ["note"], message: "Required" }] } };
  },
};
const add = (ctx: PluginContext) =>
  ctx.postFields.add({
    label: "Corrections",
    description: "What was fixed.",
    schema: noteSchema,
    fields: [{ key: "note", label: "Note", kind: "textarea" as const, maxLength: 200 }],
  });
createPluginRegistry([withSetup("livefix", add)]);

const doc: RichTextDoc = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }],
};

async function postWithNote() {
  const t = await contentTestDeps();
  await updateSettings(t.deps, as("owner"), { plugins: { livefix: "on" } });
  const post = await createPost(t.deps, as("editor"), {
    translations: [{ locale: "en", title: "Storm", slug: "storm", body: doc }],
  });
  await savePostPluginFields(t.deps, as("editor"), post.id, "livefix", { note: "Date fixed." });
  const read = async () => listLivePostFields(t.deps, (await getSettings(t.deps)).settings, post.id, "en");
  return { t, post, read };
}

describe("plugin fields of a live post", () => {
  it("reads nothing of a draft, the fields of the published post, and nothing once it is trashed", async () => {
    const { t, post, read } = await postWithNote();
    expect(await read()).toEqual({});
    await transitionPost(t.deps, as("editor"), post.id, { to: "published" });
    expect(await read()).toEqual({ livefix: { note: "Date fixed." } });
    await transitionPost(t.deps, as("editor"), post.id, { to: "draft" });
    await trashPost(t.deps, as("editor"), post.id);
    expect(await read()).toEqual({});
  });

  it("reads nothing while the plugin is off, and drops a stored value its schema no longer takes", async () => {
    const { t, post, read } = await postWithNote();
    await transitionPost(t.deps, as("editor"), post.id, { to: "published" });
    await t.deps.db.update(postPluginFields).set({ data: { note: 5 } });
    expect(await read()).toEqual({});
    await updateSettings(t.deps, as("owner"), { plugins: { livefix: "off" } });
    expect(await read()).toEqual({});
  });
});
