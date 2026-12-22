import type { PluginInfo, Post } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { dataFields } from "../apps/screen-form";
import { Api } from "../core/api";
import {
  ALL_LANGUAGES,
  fieldParts,
  fieldsBody,
  type PostFieldsApp,
  postFieldsApps,
  readPostFields,
  savePostFields,
} from "./post-fields.api";

const app = (id: string, postFields: PluginInfo["postFields"]): PluginInfo => ({
  id,
  about: { name: id, what: "An app.", adds: "fields.", icon: "grid" },
  version: "1.0.0",
  plan: "free",
  status: postFields ? "on" : "off",
  admin: [],
  screens: [],
  settings: [],
  inboxes: [],
  postFields,
});

const fields = [
  { key: "note", label: "Note", kind: "textarea" as const },
  { key: "major", label: "Major", kind: "checkbox" as const },
];

const perLocale: PostFieldsApp = {
  plugin: "fixes",
  label: "Corrections",
  fields,
  inputs: dataFields(fields),
  perLocale: true,
};

describe("apps that add fields to posts", () => {
  it("lists only the apps that send a post form", () => {
    const form = { label: "Corrections", fields, perLocale: false };
    expect(postFieldsApps([app("off", null), app("fixes", form)])).toEqual([
      { plugin: "fixes", label: "Corrections", fields, inputs: dataFields(fields), perLocale: false },
    ]);
  });

  it("fills one part per translation from the saved per-language value, empty where none", () => {
    const saved = { en: { note: "Date fixed.", major: true } };
    expect(fieldParts(perLocale, saved, ["en", "fa"])).toEqual({
      en: { note: "Date fixed.", major: true },
      fa: {},
    });
  });

  it("saves each translation's value and leaves out a translation with every input empty", () => {
    const parts = { en: { note: "", major: false }, fa: { note: "تاریخ درست شد.", major: false } };
    expect(fieldsBody(perLocale, parts)).toEqual({ fa: { note: "تاریخ درست شد.", major: false } });
  });

  it("keeps one part and one value for fields that are not per language", () => {
    const plain = { ...perLocale, perLocale: false };
    const parts = fieldParts(plain, { note: "Date fixed." }, ["en", "fa"]);
    expect(parts).toEqual({ [ALL_LANGUAGES]: { note: "Date fixed." } });
    expect(fieldsBody(plain, parts)).toEqual({ note: "Date fixed.", major: false });
  });
});

describe("the version of a post whose fields are changed", () => {
  const post = { id: "P1", updatedAt: "2026-01-01T00:00:00.000Z" } as Post;

  it("is read before the fields, so fields saved in between count as a change", async () => {
    const calls: string[] = [];
    const api = new Api(async (path) => {
      calls.push(path);
      return Response.json(path.endsWith("plugin-fields") ? { fixes: { note: "x" } } : post);
    });
    expect(await readPostFields(api, "P1")).toEqual({ post, saved: { fixes: { note: "x" } } });
    expect(calls).toEqual(["/api/admin/posts/P1", "/api/admin/posts/P1/plugin-fields"]);
  });

  it("goes with every save", async () => {
    let sent = "";
    const api = new Api(async (path, init) => {
      sent = `${init.method} ${path}`;
      return Response.json({ data: {}, updatedAt: post.updatedAt });
    });
    await savePostFields(api, post, "fixes", { note: "x" });
    expect(sent).toBe(
      "PUT /api/admin/posts/P1/plugin-fields/fixes?baseRevision=2026-01-01T00%3A00%3A00.000Z",
    );
  });
});
