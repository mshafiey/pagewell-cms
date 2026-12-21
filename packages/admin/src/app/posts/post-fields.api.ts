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

/** The languages the post has a translation in: one box each for per-locale fields. */
export const readPostLocales = async (api: Api, postId: string): Promise<string[]> =>
  (await api.get<Post>(`posts/${enc(postId)}`)).translations.map((t) => t.locale);

export const savePostFields = (api: Api, postId: string, plugin: string, data: Record<string, unknown>) =>
  api.put<{ data: Record<string, unknown> }>(`posts/${enc(postId)}/plugin-fields/${enc(plugin)}`, data);

/** Locale → the form's values of per-locale fields, one entry per translation. */
export function perLocaleValues(
  fields: readonly PluginScreenField[],
  saved: Record<string, unknown> | undefined,
  locales: readonly string[],
): Record<string, FormValues> {
  return Object.fromEntries(
    locales.map((l) => {
      const one = saved?.[l];
      return [l, formValues(fields, one && typeof one === "object" ? (one as Record<string, unknown>) : {})];
    }),
  );
}

/** The per-locale body to save: a translation whose inputs are all empty or unticked is left out. */
export function perLocaleData(
  fields: readonly PluginScreenField[],
  values: Record<string, FormValues>,
): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const [locale, v] of Object.entries(values)) {
    const data = itemData(fields, v);
    if (Object.values(data).some((x) => x !== false)) out[locale] = data;
  }
  return out;
}
