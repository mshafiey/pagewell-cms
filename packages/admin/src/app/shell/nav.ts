import type { PluginAdminPage, PluginInfo } from "@pagewell/schemas";
import { type AdminPageLink, adminPages, inboxLinks, screenLinks, settingsApps } from "../apps/apps.api";
import { mayManageSettings, mayOrganise, mayReadMessages } from "../core/roles";
import { settingsGroups } from "../settings/settings-links";
import { type IconName, iconNamed } from "../shared/icon";

/** One line of the menu. `exact`: it is not the current one on the screens below its address. */
export type NavItem = { path: string; label: string; icon: IconName; exact?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

type Role = string | undefined;
type OwnItem = NavItem & { may?: (role: Role) => boolean };

const allowed = (items: OwnItem[], role: Role): NavItem[] =>
  items.filter((item) => item.may?.(role) ?? true).map(({ may: _, ...item }) => item);

const pageItem = ({ plugin, page }: AdminPageLink): NavItem => ({
  path: `/apps/${plugin}/${page.name}`,
  label: page.label,
  icon: iconNamed(page.icon, "list"),
});

/** The pages the apps draw themselves (ADR 0102), in this part of the menu. */
const appPages = (apps: PluginInfo[], group: PluginAdminPage["group"]): NavItem[] =>
  adminPages(apps)
    .filter((l) => l.page.group === group)
    .map(pageItem);

/** Whether the app draws the screen or inbox with this name itself (ADR 0102). */
const drawnByApp = (apps: PluginInfo[]) => {
  const own = new Set(adminPages(apps).map((l) => `${l.plugin}/${l.page.name}`));
  return (plugin: string, name: string) => own.has(`${plugin}/${name}`);
};

/** The ready screens, but not one an app draws itself. */
const appScreens = (apps: PluginInfo[]): NavItem[] => {
  const drawn = drawnByApp(apps);
  return screenLinks(apps)
    .filter((l) => !drawn(l.plugin, l.screen.name))
    .map((l) => ({ path: `/apps/${l.plugin}/${l.screen.name}`, label: l.screen.label, icon: "list" }));
};

/** The ready inboxes, but not one an app draws itself. */
const appInboxes = (apps: PluginInfo[]): NavItem[] => {
  const drawn = drawnByApp(apps);
  return inboxLinks(apps)
    .filter((l) => !drawn(l.plugin, l.inbox.name))
    .map((l) => ({
      path: `/apps/${l.plugin}/inbox/${l.inbox.name}`,
      label: l.inbox.label,
      icon: "mail",
    }));
};

const appSettings = (apps: PluginInfo[]): NavItem[] =>
  settingsApps(apps).map((p) => ({
    path: `/apps/${p.id}/settings`,
    label: `${p.about.name} settings`,
    icon: "gear",
  }));

/** What a person works on, in groups; the screens and settings of the apps that are on are among them. */
export const mainNav = (role: Role, apps: PluginInfo[]): NavGroup[] => [
  {
    label: "",
    items: [
      { path: "/", label: "Your site", icon: "home", exact: true },
      { path: "/approvals", label: "Approvals", icon: "check" },
    ],
  },
  {
    label: "Content",
    items: [
      { path: "/posts", label: "Posts", icon: "file" },
      ...allowed([{ path: "/taxonomy", label: "Categories", icon: "tag", may: mayOrganise }], role),
      { path: "/media", label: "Photos", icon: "photo" },
      { path: "/lists", label: "Lists", icon: "list" },
      ...appPages(apps, "content"),
      ...appScreens(apps),
    ],
  },
  {
    label: "Site",
    items: [
      { path: "/edit", label: "Edit my website", icon: "pen" },
      ...allowed([{ path: "/apps", label: "Apps", icon: "grid", exact: true, may: mayManageSettings }], role),
      ...appPages(apps, "site"),
      ...appSettings(apps),
      ...allowed(
        [
          {
            path: "/get-found",
            label: "Get found",
            icon: "search",
            may: mayManageSettings,
          },
          { path: "/redirects", label: "Redirects", icon: "redirect", may: mayOrganise },
        ],
        role,
      ),
      { path: "/business", label: "Business and voice", icon: "building" },
    ],
  },
];

/** The quieter links at the foot of the menu. */
export const systemNav = (role: Role, apps: PluginInfo[]): NavItem[] => [
  { path: "/connect-ai", label: "Connect your AI", icon: "sparkle" },
  ...allowed([{ path: "/users", label: "Team", icon: "users", may: mayManageSettings }], role),
  ...allowed([{ path: "/messages", label: "Messages", icon: "mail", may: mayReadMessages }], role),
  ...appInboxes(apps),
  ...allowed(
    [
      { path: "/audit", label: "Activity log", icon: "clock", may: mayManageSettings },
      {
        path: "/settings",
        label: "Settings",
        icon: "gear",
        exact: true,
        may: (r) => settingsGroups(r).length > 0,
      },
    ],
    role,
  ),
];

/** The floating menu of a phone: the tabs, the button for every screen, and the round + button. */
export type PhoneBar = { tabs: NavItem[]; all: { label: string; icon: IconName }; add: NavItem };

const HOME: NavItem = { path: "/", label: "Your site", icon: "home", exact: true };
const ADD: NavItem = { path: "/posts/new", label: "New post", icon: "plus" };

/** Two tabs fit beside "Your site": those of the apps when an app names some, else posts and the website. */
export function phoneBar(apps: PluginInfo[]): PhoneBar {
  const links = adminPages(apps);
  const tabs = links.filter((l) => l.page.phone).slice(0, 2);
  const make = links.find((l) => l.page.create);
  const add = make
    ? { path: `${pageItem(make).path}/new`, label: make.page.create ?? "", icon: ADD.icon }
    : ADD;
  if (tabs.length === 0)
    return {
      tabs: [
        HOME,
        { path: "/posts", label: "Posts", icon: "file" },
        { path: "/edit", label: "Edit", icon: "pen" },
      ],
      all: { label: "More", icon: "grid" },
      add,
    };
  return { tabs: [HOME, ...tabs.map(pageItem)], all: { label: "Menu", icon: "lines" }, add };
}
