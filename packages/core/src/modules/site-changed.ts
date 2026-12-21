import type { ContentStatus } from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import type { Deps } from "../deps.js";
import { AppError } from "../errors.js";
import { requirePermission } from "../permissions/permissions.js";
import type { CorePermission } from "../permissions/roles.js";

export type ContentEvent = { type: "post" | "page"; id: string; by: string };

/** How one post, page or plugin item changed on the live site (the outgoing webhook, ADR 0063). */
export type LiveChange = "published" | "updated" | "unpublished";
/** One kind of change for one or more items of one type (a scheduled run sends many at once). */
export type LiveEvent = { type: string; ids: string[]; change: LiveChange; by: string };

/** What changed on the live site. Areas come with the module that changes them. */
export type SiteArea = "content" | "taxonomy" | "menu" | "redirect" | "media" | "settings";

declare module "../hooks.js" {
  interface HookEvents {
    /** The live site changed without a publish: cached public pages must not be served again. */
    "site:changed": { area: SiteArea; by: string };
    /** Before a post or page is written (create or content save). */
    "content:beforeSave": ContentEvent;
    /** After a post's or page's content or status changed (search index, previews). */
    "content:afterChange": ContentEvent;
    /**
     * A post or page went live. `by` is `system` for a scheduled publish. `batched`: the site
     * version was already bumped in the same batch, so listeners need not bump it again.
     */
    "content:afterPublish": ContentEvent & { batched?: true };
    /** A post, page or plugin item went live, changed while live, or left the live site. */
    "content:live": LiveEvent;
  }
}

export const emitLive = (deps: Pick<Deps, "hooks">, event: LiveEvent) =>
  deps.hooks.emit("content:live", event);

export const emitSiteChanged = (deps: Pick<Deps, "hooks">, area: SiteArea, actor: Actor) =>
  deps.hooks.emit("site:changed", { area, by: actor.userId });

/**
 * For changes that go live at once or cannot be undone (settings, deleting for good): people
 * only, even if a role ever gives the AI this permission. Checks the permission first,
 * so a person without it gets the usual answer.
 */
export function requireHumanPermission(actor: Actor, permission: CorePermission): void {
  requirePermission(actor, permission);
  if (actor.type === "ai") throw new AppError("forbidden", "AI clients cannot change this");
}

/** Hooks after a workflow move: going live is a publish; leaving live changes the site without one. */
export async function emitTransition(
  deps: Pick<Deps, "hooks">,
  actor: Actor,
  content: { type: "post" | "page"; id: string },
  from: ContentStatus,
  to: ContentStatus,
): Promise<void> {
  const event = { ...content, by: actor.userId };
  await deps.hooks.emit("content:afterChange", event);
  if (to === "published") {
    await deps.hooks.emit("content:afterPublish", event);
    await emitLive(deps, { type: content.type, ids: [content.id], change: "published", by: actor.userId });
  } else if (from === "published") {
    await emitSiteChanged(deps, "content", actor);
    await emitLive(deps, { type: content.type, ids: [content.id], change: "unpublished", by: actor.userId });
  }
}
