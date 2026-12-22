import { type ContentStatus, type Permission, PermissionSchema, type Role } from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import { AppError } from "../errors.js";
import { BUILTIN_ROLES, CORE_PERMISSIONS } from "./roles.js";

/** A permission a plugin adds, and the built-in roles that get it. */
export type PluginPermission = { permission: Permission; roles: readonly Role[] };

// The AI writes drafts only (ADR 0007). An allow-list, not a deny-list: plugins choose their own
// names, so only these actions can ever reach the AI, and never on these resources.
const AI_DENIED_RESOURCES = new Set(["settings", "users", "roles", "plugins", "audit", "messages"]);
const AI_SAFE_ACTION = /^(read|create|edit|edit_own)$|_draft$/;
// A `*_draft` action must not hide a live or destructive one (`publish_draft`, `delete_draft`).
const AI_UNSAFE_WORD = /publish|delete|remove|trash|purge/;

/** Whether a permission may ever be granted to the AI (the `ai_assistant` role or an AI actor). */
export function isAiSafe(permission: string): boolean {
  const [resource = "", action = ""] = permission.split(":");
  if (AI_DENIED_RESOURCES.has(resource) || AI_UNSAFE_WORD.test(action)) return false;
  return AI_SAFE_ACTION.test(action);
}

const CORE_RESOURCES = new Set(CORE_PERMISSIONS.map((p) => p.split(":")[0]));
const pluginGrants = new Map<Permission, ReadonlySet<Role>>();

/**
 * The plugin registry calls this once per plugin at startup, never per request: a name can be
 * registered only once. A plugin may not add to or widen a core resource, and may grant
 * `ai_assistant` only AI-safe permissions. Both fail loudly at startup.
 */
export function registerPermissions(defs: readonly PluginPermission[]): void {
  for (const { permission, roles } of defs) {
    PermissionSchema.parse(permission);
    if (CORE_RESOURCES.has(permission.split(":")[0] ?? "")) {
      throw new Error(`Plugin permission uses a core resource: ${permission}`);
    }
    if (roles.includes("ai_assistant") && !isAiSafe(permission)) {
      throw new Error(`Permission is not AI-safe, cannot grant it to ai_assistant: ${permission}`);
    }
    if (pluginGrants.has(permission)) throw new Error(`Permission already registered: ${permission}`);
    pluginGrants.set(permission, new Set(roles));
  }
}

function roleHas(role: Role, permission: string): boolean {
  if (role === "ai_assistant" && !isAiSafe(permission)) return false;
  if ((BUILTIN_ROLES[role].permissions as readonly string[]).includes(permission)) return true;
  return pluginGrants.get(permission)?.has(role) ?? false;
}

/**
 * Whether the actor may do this. An AI actor gets only what both its user's role and the
 * `ai_assistant` role allow, so the AI never has more power than the person it acts for.
 */
export function can(actor: Actor, permission: Permission): boolean {
  if (!roleHas(actor.role, permission)) return false;
  return actor.type !== "ai" || roleHas("ai_assistant", permission);
}

export const noPermission = () => new AppError("forbidden", "You do not have permission to do this");

/** Throws `forbidden` unless `can(actor, permission)`. Services call this first. */
export function requirePermission(actor: Actor, permission: Permission): void {
  if (!can(actor, permission)) throw noPermission();
}

/** A post or page that is not a draft. */
export type LiveItem = { kind: "post" | "page"; status: ContentStatus };

/** The AI's refusal names the item's real state and what the AI can do instead. */
export const aiDraftsOnly = ({ kind, status }: LiveItem): string =>
  `This ${kind} is ${status === "scheduled" ? "scheduled to go live" : status}, so you cannot change or submit it. ` +
  (kind === "page"
    ? "Change it in the owner's test preview with change_website; the owner applies it."
    : "You change drafts only: send the change with propose_change and the owner approves it.");

/** Changing live content: the AI gets a plain "drafts only" answer, not "no permission". */
export function requireLiveRight(actor: Actor, permission: Permission, item: LiveItem): void {
  if (actor.type === "ai") throw new AppError("forbidden", aiDraftsOnly(item));
  requirePermission(actor, permission);
}
