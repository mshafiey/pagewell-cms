import type { CreateMenuInput, Locale, Menu, MenuItem } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { findMenu } from "./menu-rows";

/** The places a theme shows a menu in. */
export const PLACES = [
  { key: "main", name: "At the top" },
  { key: "footer", name: "At the bottom" },
] as const;

export type MenuPlace = { key: string; locale: Locale };

export const listMenus = (api: Api) => api.get<Menu[]>("menus");

const sameLinks = (a: Menu | undefined, b: Menu | undefined) =>
  JSON.stringify(a?.items ?? []) === JSON.stringify(b?.items ?? []);

/** What a save gives back: the menus as they are now, and whether the new links are in them. */
export type SavedMenus = { menus: Menu[]; saved: boolean };

/** Puts the links live. Changed by somebody else since `seen`: saves nothing, and `menus` has their version. */
export async function saveMenu(
  api: Api,
  { key, locale }: MenuPlace,
  seen: readonly Menu[],
  items: MenuItem[],
): Promise<SavedMenus> {
  const menus = await listMenus(api);
  const now = findMenu(menus, key, locale);
  if (!sameLinks(now, findMenu(seen, key, locale))) return { menus, saved: false };
  const menu = now
    ? await api.put<Menu>(`menus/${encodeURIComponent(now.id)}`, { items })
    : await api.post<Menu>("menus", { key, locale, items } satisfies CreateMenuInput);
  return { menus: [...menus.filter((m) => m.id !== menu.id), menu], saved: true };
}
