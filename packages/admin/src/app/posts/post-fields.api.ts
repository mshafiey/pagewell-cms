import type { PluginInfo, PluginScreenField, Post } from "@pagewell/schemas";
import { dataFields, itemData } from "../apps/screen-form";
import type { Api } from "../core/api";
import type { Data, DataField } from "../forms/data-fields";
import { readPost } from "./posts.api";

/**
 * One app's extra fields on posts: its id, the box's name and its form. `perLocale`: one box per
 * translation of the post, saved as `{ <locale>: value }` (ADR 0059).
 */
export type PostFieldsApp = {
  plugin: string;
  label: string;
  fields: PluginScreenField[];
  /** The same fields as the form draws them. */
  inputs: DataField[];
  perLocale: boolean;
};

const enc = encodeURIComponent;

/** The apps that are on and add fields to posts. */
export const postFieldsApps = (apps: readonly PluginInfo[]): PostFieldsApp[] =>
  apps.flatMap((p) =>
    p.postFields ? [{ plugin: p.id, ...p.postFields, inputs: dataFields(p.postFields.fields) }] : [],
  );

/** App id → that app's saved fields of one post. */
export type SavedFields = Record<string, Record<string, unknown>>;

/**
 * The post and its fields. The post comes first: fields saved between the two reads are then newer than
 * the version this person has, and the server refuses to replace them unseen.
 */
export async function readPostFields(api: Api, postId: string): Promise<{ post: Post; saved: SavedFields }> {
  const post = await readPost(api, postId);
  return { post, saved: await api.get<SavedFields>(`posts/${enc(postId)}/plugin-fields`) };
}

/**
 * Saves over the version of the post this person opened; the server refuses when somebody changed it
 * since. The answer has the post's new `updatedAt`.
 */
export const savePostFields = (api: Api, post: Post, plugin: string, data: Record<string, unknown>) =>
  api.put<{ data: Record<string, unknown>; updatedAt: string }>(
    `posts/${enc(post.id)}/plugin-fields/${enc(plugin)}?baseRevision=${enc(post.updatedAt)}`,
    data,
  );

/** The one part of an app whose fields hold one value for every translation. */
export const ALL_LANGUAGES = "";

/** Part (a locale, or `ALL_LANGUAGES`) → what the form of one app's fields holds. */
export type FieldParts = Record<string, Data>;

/** The parts of an app's box: one per translation for per-locale fields, else one. */
export const partsOf = (app: PostFieldsApp, locales: readonly string[]): readonly string[] =>
  app.perLocale ? locales : [ALL_LANGUAGES];

/** An app's parts filled from its saved value; a translation without one starts empty. */
export function fieldParts(
  app: PostFieldsApp,
  saved: Record<string, unknown> | undefined,
  locales: readonly string[],
): FieldParts {
  const savedIn = (part: string) => (app.perLocale ? saved?.[part] : saved);
  return Object.fromEntries(
    partsOf(app, locales).map((part) => {
      const one = savedIn(part);
      return [part, one && typeof one === "object" ? (one as Data) : {}];
    }),
  );
}

/** The body to save: the one value, or each translation's, leaving out one with every input empty. */
export function fieldsBody(app: PostFieldsApp, parts: FieldParts): Record<string, unknown> {
  if (!app.perLocale) return itemData(app.fields, parts[ALL_LANGUAGES] ?? {});
  const out: Record<string, Record<string, unknown>> = {};
  for (const [locale, values] of Object.entries(parts)) {
    const data = itemData(app.fields, values);
    if (Object.values(data).some((x) => x !== false)) out[locale] = data;
  }
  return out;
}
