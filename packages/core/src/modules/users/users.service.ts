import type { CreateUserInput, PaginationQuery, Role, User } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { can, requirePermission } from "../../permissions/permissions.js";
import { roleRank } from "../../permissions/roles.js";
import { recordAudit } from "../audit/audit.service.js";
import { endInvites } from "../auth/links.js";
import { type FreshSession, requireOwnFreshSession, revokeAllSessions } from "../auth/sessions.service.js";
import { emitSiteChanged } from "../site-changed.js";
import {
  deleteTwoFactorRows,
  disableUserRow,
  enableUserRow,
  findUserRow,
  insertUserRow,
  listUserNames,
  listUserRows,
  updateUserName,
  updateUserRole,
} from "./users.repo.js";

declare module "../../hooks.js" {
  interface HookEvents {
    "user.invited": { userId: string; role: Role; by: string };
    "user.role_changed": { userId: string; from: Role; to: Role; by: string };
    "user.deactivated": { userId: string; by: string };
    "user.renamed": { userId: string; by: string };
    "user.two_factor_reset": { userId: string; by: string };
  }
}

export type UserPage = { items: User[]; nextCursor: string | null };

const forbidden = (message: string) => new AppError("forbidden", message);
const changedMeanwhile = () => new AppError("conflict", "This user was changed meanwhile, reload and retry");

/** Nobody grants a role at or above their own (an admin cannot make owners or admins). */
function assertCanGrant(actor: Actor, role: Role) {
  if (roleRank(role) >= roleRank(actor.role)) throw forbidden("You cannot give a role at or above your own");
}

/** They could make invites, and may still have the links. No row says who made one, so all open ones end. */
async function endInvitesOf(deps: Deps, was: User) {
  if (can({ type: "user", userId: was.id, role: was.role }, "users:manage")) await endInvites(deps);
}

/** The target exists, is not the actor, and ranks below the actor (an admin cannot touch an owner). */
export async function manageableUser(deps: Deps, actor: Actor, userId: string): Promise<User> {
  if (userId === actor.userId) throw forbidden("You cannot change your own account here");
  const user = await findUserRow(deps.db, userId);
  if (!user) throw new AppError("not_found", "User not found");
  if (roleRank(user.role) >= roleRank(actor.role)) throw forbidden("You cannot change this user");
  return user;
}

export async function listUsers(deps: Deps, actor: Actor, query: PaginationQuery): Promise<UserPage> {
  requirePermission(actor, "users:manage");
  const rows = await listUserRows(deps.db, query.limit + 1, query.cursor);
  const items = rows.slice(0, query.limit);
  return { items, nextCursor: rows.length > query.limit ? (items.at(-1)?.id ?? null) : null };
}

/**
 * Adds an active user with no password yet. An invite link then lets them set one: shown to the
 * person who invited them, and emailed when the new user has an email.
 */
export async function inviteUser(
  deps: Deps,
  actor: Actor,
  session: FreshSession,
  input: CreateUserInput,
): Promise<User> {
  requirePermission(actor, "users:manage");
  requireOwnFreshSession(deps, actor, session);
  assertCanGrant(actor, input.role);
  const user = {
    id: deps.ids.newId(),
    username: input.username,
    email: input.email ?? null,
    displayName: input.displayName,
    role: input.role,
    status: "active" as const,
    createdAt: deps.clock.now(),
  };
  if (!(await insertUserRow(deps.db, user)))
    throw new AppError("conflict", "This username or email is taken");
  await recordAudit(deps, actor, {
    action: "user.invite",
    targetType: "user",
    targetId: user.id,
    meta: { role: user.role },
  });
  await deps.hooks.emit("user.invited", { userId: user.id, role: user.role, by: actor.userId });
  return { ...user, lastLoginAt: null };
}

/**
 * A higher role needs a recent sign-in; a lower one takes power away, which must stay quick. A higher
 * role also ends the person's open invite: it was made for less, and its maker may still have it.
 */
export async function changeUserRole(
  deps: Deps,
  actor: Actor,
  session: FreshSession,
  userId: string,
  role: Role,
): Promise<void> {
  requirePermission(actor, "users:manage");
  assertCanGrant(actor, role);
  const user = await manageableUser(deps, actor, userId);
  if (user.role === role) return;
  const higher = roleRank(role) > roleRank(user.role);
  if (higher) requireOwnFreshSession(deps, actor, session);
  if (!(await updateUserRole(deps.db, userId, user.role, role))) throw changedMeanwhile();
  await (higher ? endInvites(deps, userId) : endInvitesOf(deps, user));
  await recordAudit(deps, actor, {
    action: "user.change_role",
    targetType: "user",
    targetId: userId,
    meta: { from: user.role, to: role },
  });
  await deps.hooks.emit("user.role_changed", { userId, from: user.role, to: role, by: actor.userId });
}

/**
 * Changes a display name: a person their own, an owner anybody's. Never the AI (ADR 0007).
 * Bylines read the name from `users` at render time, so the only other work is the `site_version`
 * bump: cached public pages then show the new name with no republish.
 */
export async function changeDisplayName(
  deps: Deps,
  actor: Actor,
  userId: string,
  displayName: string,
): Promise<void> {
  // The AI never changes the live site: not as an MCP client, not as a signed-in `ai_assistant` account.
  if (actor.type !== "user" || actor.role === "ai_assistant")
    throw forbidden("AI clients cannot change this");
  if (userId !== actor.userId && actor.role !== "owner") {
    throw forbidden("Only an owner can change another person's name");
  }
  const user = await findUserRow(deps.db, userId);
  if (!user) throw new AppError("not_found", "User not found");
  if (user.displayName === displayName) return;
  if (!(await updateUserName(deps.db, userId, displayName))) throw changedMeanwhile();
  await recordAudit(deps, actor, {
    action: "user.rename",
    targetType: "user",
    targetId: userId,
    meta: { from: user.displayName, to: displayName },
  });
  await deps.hooks.emit("user.renamed", { userId, by: actor.userId });
  await emitSiteChanged(deps, "content", actor);
}

/** Who wrote these posts: display name by user id. A read for answers that already passed their own permission check. */
export const authorNames = (deps: Deps, ids: readonly string[]) => listUserNames(deps.db, ids);

/** Users are never deleted (their content and audit entries keep naming them): disable them and end their sessions and AI app connections. */
export async function deactivateUser(deps: Deps, actor: Actor, userId: string): Promise<void> {
  requirePermission(actor, "users:manage");
  const user = await manageableUser(deps, actor, userId);
  if (user.status === "disabled") return;
  if (!(await disableUserRow(deps.db, userId, user.role, deps.clock.now()))) throw changedMeanwhile();
  await endInvitesOf(deps, user);
  await recordAudit(deps, actor, { action: "user.deactivate", targetType: "user", targetId: userId });
  await deps.hooks.emit("user.deactivated", { userId, by: actor.userId });
}

/**
 * The way back from "Deactivate": the person can sign in again, with the role they had. Their old
 * sessions and AI app connections stay ended. Owner only: giving access back is a bigger step than taking it away.
 */
export async function reactivateUser(
  deps: Deps,
  actor: Actor,
  session: FreshSession,
  userId: string,
): Promise<void> {
  requirePermission(actor, "users:manage");
  if (actor.type !== "user" || actor.role !== "owner") {
    throw forbidden("Only an owner can turn a person on again");
  }
  requireOwnFreshSession(deps, actor, session);
  const user = await manageableUser(deps, actor, userId);
  if (user.status !== "disabled") return;
  if (!(await enableUserRow(deps.db, userId, deps.clock.now()))) throw changedMeanwhile();
  await recordAudit(deps, actor, { action: "user.reactivate", targetType: "user", targetId: userId });
}

/**
 * A person lost their phone or security key: an owner removes all their passkeys and their
 * authenticator app, so they sign in with password or link alone and set up a new one. Their sessions
 * end too (the lost device may still be signed in). Owner only, never for another owner (or oneself:
 * "My account" has its own remove buttons). Returns the email (if any) for a notice; `changed`
 * false = the person had no factor, nothing was written.
 */
export async function resetTwoFactor(
  deps: Deps,
  actor: Actor,
  session: FreshSession,
  userId: string,
): Promise<{ email: string | null; changed: boolean }> {
  requirePermission(actor, "users:manage");
  // Owner only: `users:manage` alone would let an admin reset editors too (rank rules come next).
  if (actor.type !== "user" || actor.role !== "owner") {
    throw forbidden("Only an owner can reset someone's sign-in methods");
  }
  requireOwnFreshSession(deps, actor, session);
  const user = await manageableUser(deps, actor, userId);
  const removed = await deleteTwoFactorRows(deps.db, userId);
  if (removed.passkeys === 0 && !removed.totp) return { email: user.email, changed: false };
  await recordAudit(deps, actor, {
    action: "user.two_factor_reset",
    targetType: "user",
    targetId: userId,
    meta: removed,
  });
  await revokeAllSessions(deps, userId);
  await deps.hooks.emit("user.two_factor_reset", { userId, by: actor.userId });
  return { email: user.email, changed: true };
}
