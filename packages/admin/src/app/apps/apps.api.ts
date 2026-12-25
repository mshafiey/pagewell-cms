import type {
  InboxEntry,
  Item,
  ItemDraftInput,
  Locale,
  PluginAdminPage,
  PluginInbox,
  PluginInfo,
  PluginScreen,
} from "@pagewell/schemas";
import type { Api } from "../core/api";

/** A screen of an app that is on, with the app it belongs to: one menu entry. */
export type ScreenLink = { plugin: string; screen: PluginScreen };
/** `page`: the type has a public page, so its drafts can get a guest preview link. */
export type ScreenList = { items: Item[]; locales: Locale[]; page: { mainLocale: Locale | null } | null };

const enc = encodeURIComponent;
const base = (plugin: string, screen: string) => `plugins/${enc(plugin)}/screens/${enc(screen)}/items`;

/** The address of one item in the admin API. */
export const screenItemPath = (plugin: string, screen: string, id: string) =>
  `${base(plugin, screen)}/${enc(id)}`;

/** The apps of this site, with the screens and settings form of each app that is on. */
export const listApps = async (api: Api): Promise<PluginInfo[]> =>
  (await api.get<{ items: PluginInfo[] }>("plugins")).items;

export const turnApp = (api: Api, id: string, on: boolean) => api.put<void>(`plugins/${enc(id)}`, { on });

export const screenLinks = (apps: PluginInfo[]): ScreenLink[] =>
  apps.flatMap((p) => p.screens.map((screen) => ({ plugin: p.id, screen })));

/** A page an app draws itself, at the same address as a schema screen of that name (ADR 0102). */
export type AdminPageLink = { plugin: string; page: PluginAdminPage };
export const adminPages = (apps: PluginInfo[]): AdminPageLink[] =>
  apps.flatMap((p) => p.admin.map((page) => ({ plugin: p.id, page })));

/** Every schema screen of the apps that are on (an app that is off lists none). */
export const listScreens = async (api: Api): Promise<ScreenLink[]> => screenLinks(await listApps(api));

/** The apps that are on and have a settings form. */
export const settingsApps = (apps: PluginInfo[]): PluginInfo[] => apps.filter((p) => p.settings.length > 0);

type SettingsAnswer = { values: Record<string, unknown> };
const settingsPath = (plugin: string) => `plugins/${enc(plugin)}/settings`;

export const readAppSettings = (api: Api, plugin: string) => api.get<SettingsAnswer>(settingsPath(plugin));

export const saveAppSettings = (api: Api, plugin: string, values: Record<string, unknown>) =>
  api.put<SettingsAnswer>(settingsPath(plugin), values);

export const findScreen = (links: ScreenLink[], plugin: string, name: string) =>
  links.find((l) => l.plugin === plugin && l.screen.name === name)?.screen ?? null;

export const listScreenItems = (api: Api, plugin: string, screen: string) =>
  api.get<ScreenList>(base(plugin, screen));

export const readScreenItem = (api: Api, plugin: string, screen: string, id: string) =>
  api.get<Item>(`${base(plugin, screen)}/${enc(id)}`);

export const saveScreenItem = (api: Api, plugin: string, screen: string, draft: ItemDraftInput) =>
  api.post<Item>(base(plugin, screen), draft);

/** Makes the version of the item this person sees live; the server refuses when somebody changed it since. */
export const publishScreenItem = (api: Api, plugin: string, screen: string, item: Item) =>
  api.post<Item>(`${base(plugin, screen)}/${enc(item.id)}/publish`, { baseRevision: item.updatedAt });

export const unpublishScreenItem = (api: Api, plugin: string, screen: string, item: Item) =>
  api.post<Item>(`${base(plugin, screen)}/${enc(item.id)}/unpublish`);

/** Makes an older version the draft, over the version this person sees; the live copy stays. */
export const restoreItemVersion = (api: Api, plugin: string, screen: string, item: Item, version: string) =>
  api.post<Item>(`${screenItemPath(plugin, screen, item.id)}/revisions/${enc(version)}/restore`, {
    baseRevision: item.updatedAt,
  });

/** The items in the trash of a screen, the last trashed first. */
export const listScreenTrash = (api: Api, plugin: string, screen: string) =>
  api.get<{ items: Item[] }>(`plugins/${enc(plugin)}/screens/${enc(screen)}/trash`);

/** The server refuses a live item. */
export const trashScreenItem = (api: Api, plugin: string, screen: string, id: string) =>
  api.post<void>(`${base(plugin, screen)}/${enc(id)}/trash`);

export const restoreScreenItem = (api: Api, plugin: string, screen: string, id: string) =>
  api.post<void>(`${base(plugin, screen)}/${enc(id)}/restore`);

/** Deletes an item of the trash for good. */
export const deleteScreenItem = (api: Api, plugin: string, screen: string, id: string) =>
  api.delete<void>(`${base(plugin, screen)}/${enc(id)}`);

/** A form inbox of an app that is on: one menu entry (`/apps/<plugin>/inbox/<form>`). */
export type InboxLink = { plugin: string; inbox: PluginInbox };

export const inboxLinks = (apps: PluginInfo[]): InboxLink[] =>
  apps.flatMap((p) => p.inboxes.map((inbox) => ({ plugin: p.id, inbox })));

const inboxBase = (plugin: string, form: string) => `plugins/${enc(plugin)}/inbox/${enc(form)}/entries`;

export type InboxPage = { items: InboxEntry[]; nextCursor: string | null };

/** One page of the entries with this status, newest first. */
export const listInbox = (api: Api, plugin: string, form: string, status: string, cursor: string | null) =>
  api.get<InboxPage>(
    `${inboxBase(plugin, form)}?limit=50&status=${enc(status)}${cursor ? `&cursor=${enc(cursor)}` : ""}`,
  );

export const setInboxStatus = (api: Api, plugin: string, form: string, id: string, status: string) =>
  api.put<InboxEntry>(`${inboxBase(plugin, form)}/${enc(id)}`, { status });

/** Makes a post draft from the entry; the entry comes back with its post id and new status. */
export const makeInboxPost = (api: Api, plugin: string, form: string, id: string) =>
  api.post<InboxEntry>(`${inboxBase(plugin, form)}/${enc(id)}/post`);

/** An entry's private photo (ADR 0051), served only to people with the form's photo permission. */
export const inboxPhotoUrl = (plugin: string, form: string, name: string) =>
  `/api/admin/plugins/${enc(plugin)}/forms/${enc(form)}/photos/${enc(name)}`;
