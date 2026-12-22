import { mayManageSettings, mayOrganise } from "../core/roles";

/** One screen under Settings. `may`: whether the role may use it; the server checks every call. */
export type SettingsLink = {
  path: string;
  title: string;
  hint: string;
  may: (role: string | undefined) => boolean;
};

const LINKS: readonly SettingsLink[] = [
  {
    path: "/settings/site",
    title: "Name and languages",
    hint: "The name of your website, its slogan, address and phone, and its languages",
    may: mayManageSettings,
  },
  {
    path: "/settings/menus",
    title: "Menus",
    hint: "The links at the top and at the bottom of your website",
    may: mayOrganise,
  },
  {
    path: "/settings/categories",
    title: "Categories and tags",
    hint: "How your posts are grouped",
    may: mayOrganise,
  },
  {
    path: "/settings/old-addresses",
    title: "Old addresses",
    hint: "Send visitors of a page that moved to the right place",
    may: mayOrganise,
  },
  {
    path: "/settings/search",
    title: "Search engines and AI",
    hint: "Prove to Google and Bing that the website is yours, and decide what AI may read",
    may: mayManageSettings,
  },
  {
    path: "/settings/people",
    title: "People",
    hint: "Who can sign in here, and what each person may do",
    may: mayManageSettings,
  },
  {
    path: "/settings/copy",
    title: "Download a copy",
    hint: "Everything you wrote, in one file to keep",
    may: mayManageSettings,
  },
  {
    path: "/webhook",
    title: "Webhook",
    hint: "Tell another system when something goes live",
    may: mayManageSettings,
  },
];

/** The screens under Settings this role may use; none: the menu has no Settings. */
export const settingsLinks = (role: string | undefined): SettingsLink[] =>
  LINKS.filter((link) => link.may(role));
