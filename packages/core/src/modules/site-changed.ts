import type { Actor } from "../actor.js";
import type { Deps } from "../deps.js";
import { AppError } from "../errors.js";
import { requirePermission } from "../permissions/permissions.js";
import type { CorePermission } from "../permissions/roles.js";

/** What changed on the live site. Areas come with the module that changes them. */
export type SiteArea = "content" | "taxonomy" | "menu" | "redirect" | "media" | "settings";

declare module "../hooks.js" {
  interface HookEvents {
    /** The live site changed without a publish: cached public pages must not be served again. */
    "site:changed": { area: SiteArea; by: string };
  }
}

export const emitSiteChanged = (deps: Pick<Deps, "hooks">, area: SiteArea, actor: Actor) =>
  deps.hooks.emit("site:changed", { area, by: actor.userId });

/**
 * For changes that go live at once or cannot be undone (settings, deleting for good): people
 * only, even if a role ever gives the AI this permission (ADR 0007). Checks the permission first,
 * so a person without it gets the usual answer.
 */
export function requireHumanPermission(actor: Actor, permission: CorePermission): void {
  requirePermission(actor, permission);
  if (actor.type === "ai") throw new AppError("forbidden", "AI clients cannot change this");
}
