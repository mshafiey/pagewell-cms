import type { AuditEntry } from "@pagewell/schemas";
import type { Api } from "../core/api";
import type { IconName } from "../shared/icon";
import type { Tint } from "../shared/tile";

/** The newest entries of the activity log; the server gives them to owners and admins. */
export const readActivity = async (api: Api): Promise<AuditEntry[]> =>
  (await api.get<{ items: AuditEntry[] }>("audit?limit=6")).items;

type Look = { icon: IconName; tint: Tint };
type Words = { thing: string } & Look;

const THINGS: Readonly<Record<string, Words>> = {
  post: { thing: "Post", icon: "file", tint: "indigo" },
  page: { thing: "Page", icon: "layout", tint: "green" },
  item: { thing: "App item", icon: "list", tint: "teal" },
  menu: { thing: "Menu", icon: "lines", tint: "amber" },
  media: { thing: "Photo", icon: "photo", tint: "pink" },
  category: { thing: "Category", icon: "tag", tint: "indigo" },
  tag: { thing: "Tag", icon: "tag", tint: "indigo" },
  redirect: { thing: "Old address", icon: "redirect", tint: "blue" },
  settings: { thing: "Settings", icon: "gear", tint: "grey" },
  user: { thing: "Person", icon: "user", tint: "pink" },
  site: { thing: "Site", icon: "home", tint: "green" },
  site_draft: { thing: "Website preview", icon: "palette", tint: "pink" },
  message: { thing: "Message", icon: "mail", tint: "blue" },
  oauth: { thing: "AI assistant", icon: "sparkle", tint: "violet" },
  auth: { thing: "Sign-in", icon: "key", tint: "grey" },
};

const VERBS: Readonly<Record<string, string>> = {
  create: "made",
  update: "changed",
  change: "changed",
  delete: "deleted",
  transition: "moved to another state",
  trash: "moved to the trash",
  restore: "restored",
  setup: "set up",
  apply: "made live",
  grant: "connected",
  revoke: "disconnected",
};

/** An entry in plain words: "Page changed" for `page.update`; an action without words here shows its own name, readable. */
export function activityWords(action: string): Look & { text: string } {
  const [thing = "", verb = ""] = action.split(".");
  const known = THINGS[thing];
  const name = known?.thing ?? thing.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
  return {
    icon: known?.icon ?? "clock",
    tint: known?.tint ?? "grey",
    text: `${name} ${VERBS[verb] ?? verb.replaceAll("_", " ")}`,
  };
}
