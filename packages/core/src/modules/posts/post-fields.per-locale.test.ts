import type { RichTextDoc } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { PluginContext } from "../../plugins/contract.js";
import { withSetup } from "../../plugins/plugins.test-utils.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import { aiAs, as, contentTestDeps } from "../content.test-utils.js";
import { listLivePostFields } from "../live/live.post-fields.js";
import { getSettings, updateSettings } from "../settings/settings.service.js";
import {
  describedPluginFieldsOf,
  readPostPluginFields,
  savePostPluginFields,
} from "./post-fields.service.js";
import { createPost, transitionPost } from "./posts.service.js";

// Per-locale plugin post fields (ADR 0059): one value per translation, and a live page gets only its
// own locale's value, never another language's.

const noteSchema = {
  safeParse: (v: unknown) => {
    const note = (v as { note?: unknown } | null)?.note;
    return typeof note === "string" && note.length > 0
      ? { success: true as const, data: { note } }
      : { success: false as const, error: { issues: [{ path: ["note"], message: "Write a note" }] } };
  },
};
const add = (ctx: PluginContext) =>
  ctx.postFields.add({
    label: "Corrections",
    description: "What was corrected, in each language.",
    schema: noteSchema,
    fields: [{ key: "note", label: "Note", kind: "textarea" as const, maxLength: 200 }],
    perLocale: true,
  });
createPluginRegistry([withSetup("langfix", add)]);

const doc: RichTextDoc = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }],
};

/** A post in an LTR and an RTL language, with the plugin on. */
async function twoLanguagePost() {
  const t = await contentTestDeps();
  await updateSettings(t.deps, as("owner"), { plugins: { langfix: "on" } });
  const post = await createPost(t.deps, as("editor"), {
    translations: [
      { locale: "en", title: "Storm", slug: "storm", body: doc },
      { locale: "fa", title: "طوفان", slug: "طوفان", body: doc },
    ],
  });
  const live = async (locale: "en" | "fa" | "de") =>
    listLivePostFields(t.deps, (await getSettings(t.deps)).settings, post.id, locale);
  return { t, post, live };
}

describe("per-locale plugin fields on posts", () => {
  it("saves one checked value per translation and reads the whole map back", async () => {
    const { t, post } = await twoLanguagePost();
    const body = { en: { note: "Date fixed." }, fa: { note: "تاریخ درست شد." } };
    expect(await savePostPluginFields(t.deps, as("editor"), post.id, "langfix", body)).toMatchObject({
      data: body,
    });
    expect(await readPostPluginFields(t.deps, as("editor"), post.id)).toEqual({ langfix: body });
  });

  it("refuses a language the post has no translation in, and names the language of a bad value", async () => {
    const { t, post } = await twoLanguagePost();
    const save = (body: unknown) => savePostPluginFields(t.deps, as("editor"), post.id, "langfix", body);
    await expect(save({ de: { note: "x" } })).rejects.toMatchObject({
      code: "validation",
      fields: { de: ["Not a language of this post"] },
    });
    await expect(save({ fa: { note: "" } })).rejects.toMatchObject({
      code: "validation",
      fields: { "fa.note": ["Write a note"] },
    });
    await expect(save({ note: "one value for all" })).rejects.toMatchObject({ code: "validation" });
    expect(await readPostPluginFields(t.deps, as("editor"), post.id)).toEqual({});
  });

  it("refuses a __proto__ key, as JSON gives it, and stores nothing", async () => {
    const { t, post } = await twoLanguagePost();
    const body = JSON.parse('{"__proto__": {"note": "x"}, "en": {"note": "Date fixed."}}');
    await expect(savePostPluginFields(t.deps, as("editor"), post.id, "langfix", body)).rejects.toMatchObject({
      code: "validation",
      fields: { ["__proto__"]: ["Not a language of this post"] },
    });
    expect(await readPostPluginFields(t.deps, as("editor"), post.id)).toEqual({});
  });

  it("refuses the AI saving per-language fields", async () => {
    const { t, post } = await twoLanguagePost();
    await expect(
      savePostPluginFields(t.deps, aiAs("owner"), post.id, "langfix", { en: { note: "x" } }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(await readPostPluginFields(t.deps, as("editor"), post.id)).toEqual({});
  });

  it("gives a live page its own locale's value only, never another language's", async () => {
    const { t, post, live } = await twoLanguagePost();
    const body = { en: { note: "Date fixed." }, fa: { note: "تاریخ درست شد." } };
    await savePostPluginFields(t.deps, as("editor"), post.id, "langfix", body);
    await transitionPost(t.deps, as("editor"), post.id, { to: "published" });
    expect(await live("en")).toEqual({ langfix: { note: "Date fixed." } });
    expect(await live("fa")).toEqual({ langfix: { note: "تاریخ درست شد." } });
  });

  it("falls back to none, not to another language, when a translation has no value", async () => {
    const { t, post, live } = await twoLanguagePost();
    await savePostPluginFields(t.deps, as("editor"), post.id, "langfix", { en: { note: "Date fixed." } });
    await transitionPost(t.deps, as("editor"), post.id, { to: "published" });
    expect(await live("fa")).toEqual({});
    expect(await live("de")).toEqual({});
  });

  it("tells the AI the fields are per language", async () => {
    const { t, post } = await twoLanguagePost();
    expect(await describedPluginFieldsOf(t.deps, post.id)).toEqual({
      langfix: {
        label: "Corrections",
        about: "What was corrected, in each language.",
        perLocale: true,
        data: null,
      },
    });
  });
});
