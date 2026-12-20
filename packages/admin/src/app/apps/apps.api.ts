import type { Item, Locale, PluginInfo, PluginScreen } from "@pagewell/schemas";
import type { Api } from "../core/api";

/** A screen of an app that is on, with the app it belongs to: one menu entry. */
export type ScreenLink = { plugin: string; screen: PluginScreen };
export type ScreenList = { items: Item[]; locales: Locale[] };
/** What the edit form sends: `id` is missing for a new item. */
export type ItemDraft = { id?: string; locale: Locale; slug: string; data: Record<string, unknown> };

const enc = encodeURIComponent;
const base = (plugin: string, screen: string) => `plugins/${enc(plugin)}/screens/${enc(screen)}/items`;

/** Every schema screen of the apps that are on (an app that is off lists none). */
export async function listScreens(api: Api): Promise<ScreenLink[]> {
  const { items } = await api.get<{ items: PluginInfo[] }>("plugins");
  return items.flatMap((p) => p.screens.map((screen) => ({ plugin: p.id, screen })));
}

export const findScreen = (links: ScreenLink[], plugin: string, name: string) =>
  links.find((l) => l.plugin === plugin && l.screen.name === name)?.screen ?? null;

export const listScreenItems = (api: Api, plugin: string, screen: string) =>
  api.get<ScreenList>(base(plugin, screen));

export const readScreenItem = (api: Api, plugin: string, screen: string, id: string) =>
  api.get<Item>(`${base(plugin, screen)}/${enc(id)}`);

export const saveScreenItem = (api: Api, plugin: string, screen: string, draft: ItemDraft) =>
  api.post<Item>(base(plugin, screen), draft);

/** Makes the item live (`publish`) or takes it off the site (`unpublish`). */
export const setScreenItemLive = (api: Api, plugin: string, screen: string, id: string, live: boolean) =>
  api.post<Item>(`${base(plugin, screen)}/${enc(id)}/${live ? "publish" : "unpublish"}`);
