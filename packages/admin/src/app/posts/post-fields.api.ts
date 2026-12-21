import type { PluginInfo, PluginScreenField, Post } from "@pagewell/schemas";
import { type FormValues, formValues, itemData } from "../apps/screen-form";
import type { Api } from "../core/api";

/**
 * One app's extra fields on posts: its id, the box's name and its form. `perLocale`: one box per
 * translation of the post, saved as `{ <locale>: value }` (ADR 0059).
 */
export type PostFieldsApp = {
  plugin: string;
  label: string;
  fields: PluginScreenField[];
  perLocale: boolean;
};

const enc = encodeURIComponent;

/** The apps that are on and add fields to posts. */
export const postFieldsApps = (apps: readonly PluginInfo[]): PostFieldsApp[] =>
  apps.flatMap((p) => (p.postFields ? [{ plugin: p.id, ...p.postFields }] : []));

/** App id → that app's saved fields of one post. */
export const readPostFields = (api: Api, postId: string) =>
  api.get<Record<string, Record<string, unknown>>>(`posts/${enc(postId)}/plugin-fields`);

/**
 * The languages the post has a translation in: one part each for per-locale fields. This screen is
 * opened by its own address (from Approvals), so it reads the post itself.
 */
export const readPostLocales = async (api: Api, postId: string): Promise<string[]> =>
  (await api.get<Post>(`posts/${enc(postId)}`)).translations.map((t) => t.locale);

export const savePostFields = (api: Api, postId: string, plugin: string, data: Record<string, unknown>) =>
  api.put<{ data: Record<string, unknown> }>(`posts/${enc(postId)}/plugin-fields/${enc(plugin)}`, data);

/** The one part of an app whose fields hold one value for every translation. */
export const ALL_LANGUAGES = "";

/** Part (a locale, or `ALL_LANGUAGES`) → the form's values of one app's fields. */
export type FieldParts = Record<string, FormValues>;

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
      return [
        part,
        formValues(app.fields, one && typeof one === "object" ? (one as Record<string, unknown>) : {}),
      ];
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
