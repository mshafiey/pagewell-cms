import { mayManageSettings, mayOrganise } from "../core/roles";
import type { IconName } from "../shared/ui/icon";

/** One screen under Settings. `may`: whether the role may use it; the server checks every call. */
type SettingsLink = {
  path: string;
  icon: IconName;
  title: string;
  hint: string;
  may: (role: string | undefined) => boolean;
};
export type SettingsGroup = { label: string; rows: SettingsLink[] };

const link = (
  path: string,
  icon: IconName,
  title: string,
  hint: string,
  may = mayManageSettings,
): SettingsLink => ({ path, icon, title, hint, may });

const GROUPS: readonly SettingsGroup[] = [
  {
    label: "Your site",
    rows: [
      link("/settings/site", "gear", "Site and languages", "Name, address, opening hours and languages"),
      link("/settings/people", "users", "Team", "Who can sign in"),
      link("/pages", "layout", "Pages", "Older versions, links to show a draft, and the trash", mayOrganise),
      link("/settings/menus", "lines", "Menus", "The links at the top and at the bottom", mayOrganise),
    ],
  },
  {
    label: "Extras",
    rows: [
      link("/apps", "grid", "Apps", "Switch features on"),
      link("/get-found", "search", "Get found", "Score, AI search and tips"),
      link("/settings/search", "external", "Connections", "Search engines, and what AI may read"),
      link("/connect-ai", "sparkle", "Connect your AI", "Claude, ChatGPT or Gemini writes drafts"),
      link("/activity", "clock", "Activity log", "Who changed what"),
      link("/settings/copy", "file", "Export", "Everything you wrote, in one file to keep"),
      link("/webhook", "redirect", "Webhook", "Tell another system when something goes live"),
    ],
  },
];

/** The screens under Settings this role may use; none: the menu has no Settings. */
export const settingsGroups = (role: string | undefined): SettingsGroup[] =>
  GROUPS.map((group) => ({ ...group, rows: group.rows.filter((row) => row.may(role)) })).filter(
    (group) => group.rows.length > 0,
  );
