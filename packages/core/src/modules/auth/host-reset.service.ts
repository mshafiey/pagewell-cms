import { and, eq } from "drizzle-orm";
import { userRoles, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { type IssuedLink, issueLink } from "./links.js";

/**
 * The hosting reset (ADR 0018): run by a command with hosting access, never from the web. It makes
 * a reset link for an active owner that works once for 15 minutes. With one owner, `username` may
 * be left out. Using the link sets a new password, ends every session and removes the second
 * factors (`setPasswordWithLink`).
 */
export async function createHostResetLink(
  deps: Deps,
  options: { username?: string } = {},
): Promise<IssuedLink> {
  const owners = await deps.db
    .select({ id: users.id, username: users.username })
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .where(and(eq(userRoles.roleId, "owner"), eq(users.status, "active")));
  const wanted = options.username?.toLowerCase();
  const matches = wanted === undefined ? owners : owners.filter((o) => o.username === wanted);
  if (matches.length === 0) throw new AppError("not_found", "No active owner with this username");
  const [owner] = matches;
  if (!owner || matches.length > 1) {
    throw new AppError("validation", "This site has more than one owner: name the username");
  }
  const link = await issueLink(deps, owner.id, "host_reset");
  await recordAudit(deps, null, { action: "auth.host_reset_link", targetType: "user", targetId: owner.id });
  return link;
}
