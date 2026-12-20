import type { PluginInfo, PluginScreenField } from "@pagewell/schemas";
import type { Api } from "../core/api";

/** One app's extra fields on posts: its id, the box's name and its form. */
export type PostFieldsApp = { plugin: string; label: string; fields: PluginScreenField[] };

const enc = encodeURIComponent;

/** The apps that are on and add fields to posts. */
export const postFieldsApps = (apps: readonly PluginInfo[]): PostFieldsApp[] =>
  apps.flatMap((p) => (p.postFields ? [{ plugin: p.id, ...p.postFields }] : []));

/** App id → that app's saved fields of one post. */
export const readPostFields = (api: Api, postId: string) =>
  api.get<Record<string, Record<string, unknown>>>(`posts/${enc(postId)}/plugin-fields`);

export const savePostFields = (api: Api, postId: string, plugin: string, data: Record<string, unknown>) =>
  api.put<{ data: Record<string, unknown> }>(`posts/${enc(postId)}/plugin-fields/${enc(plugin)}`, data);
