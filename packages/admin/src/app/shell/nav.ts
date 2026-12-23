import type { PluginInfo } from "@pagewell/schemas";
import { inboxLinks, screenLinks, settingsApps } from "../apps/apps.api";
import { mayManageSettings, mayOrganise, mayReadMessages } from "../core/roles";
import { settingsGroups } from "../settings/settings-links";
import type { IconName } from "../shared/icon";

/** One line of the menu. `exact`: it is not the current one on the screens below its address. */
export type NavItem = { path: string; label: string; icon: IconName; exact?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

type Role = string | undefined;
type OwnItem = NavItem & { may?: (role: Role) => boolean };

const allowed = (items: OwnItem[], role: Role): NavItem[] =>
  items.filter((item) => item.may?.(role) ?? true).map(({ may: _, ...item }) => item);

const appScreens = (apps: PluginInfo[]): NavItem[] =>
  screenLinks(apps).map((l) => ({
    path: `/apps/${l.plugin}/${l.screen.name}`,
    label: l.screen.label,
    icon: "list",
  }));

const appInboxes = (apps: PluginInfo[]): NavItem[] =>
  inboxLinks(apps).map((l) => ({
    path: `/apps/${l.plugin}/inbox/${l.inbox.name}`,
    label: l.inbox.label,
    icon: "mail",
  }));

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
      ...allowed(
        [{ path: "/settings/categories", label: "Categories", icon: "tag", may: mayOrganise }],
        role,
      ),
      { path: "/photos", label: "Photos", icon: "photo" },
      { path: "/lists", label: "Lists", icon: "list" },
      ...appScreens(apps),
    ],
  },
  {
    label: "Site",
    items: [
      { path: "/edit", label: "Edit my website", icon: "pen" },
      ...allowed([{ path: "/apps", label: "Apps", icon: "grid", exact: true, may: mayManageSettings }], role),
      ...appSettings(apps),
      ...allowed(
        [
          {
            path: "/get-found",
            label: "Get found",
            icon: "search",
            may: mayManageSettings,
          },
          { path: "/settings/old-addresses", label: "Redirects", icon: "redirect", may: mayOrganise },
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
  ...allowed([{ path: "/settings/people", label: "Team", icon: "users", may: mayManageSettings }], role),
  ...allowed([{ path: "/messages", label: "Messages", icon: "mail", may: mayReadMessages }], role),
  ...appInboxes(apps),
  ...allowed(
    [
      { path: "/activity", label: "Activity log", icon: "clock", may: mayManageSettings },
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

/** The tabs of the floating menu on a phone; "More" beside them has every screen. */
export const PHONE_TABS: readonly NavItem[] = [
  { path: "/", label: "Your site", icon: "home", exact: true },
  { path: "/posts", label: "Posts", icon: "file" },
  { path: "/edit", label: "Edit", icon: "layout" },
];
