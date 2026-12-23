import type { Role, User } from "@pagewell/schemas";
import type { CurrentUser } from "../core/auth";

/** The roles from the most to the least power, in the words of the screen. */
export const ROLES: readonly { role: Role; name: string; can: string }[] = [
  { role: "owner", name: "Owner", can: "Everything." },
  {
    role: "admin",
    name: "Admin",
    can: "Everything on the website, its settings, and the people below an admin.",
  },
  {
    role: "editor",
    name: "Editor",
    can: "Writes and publishes all pages and posts, menus and categories. No settings.",
  },
  { role: "author", name: "Author", can: "Writes their own posts. Somebody else publishes them." },
  { role: "ai_assistant", name: "AI assistant", can: "Writes drafts only." },
];

const rank = (role: string | undefined) => {
  const at = ROLES.findIndex((r) => r.role === role);
  return at < 0 ? ROLES.length : at;
};

export const roleName = (role: Role): string => ROLES[rank(role)]?.name ?? role;

/** The roles a person may give: only below their own. An AI connects through its person, so it needs no role here. */
export const rolesToGive = (mine: string | undefined) =>
  ROLES.filter((r) => rank(r.role) > rank(mine) && r.role !== "ai_assistant");

/** Whether to show buttons for this person: never oneself, only people below. The server checks every call. */
export const mayChange = (me: CurrentUser | null, person: Pick<User, "id" | "role">): boolean =>
  me !== null && person.id !== me.userId && rank(person.role) > rank(me.role);
