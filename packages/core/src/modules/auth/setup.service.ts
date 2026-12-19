import type { SetupInput } from "@pagewell/schemas";
import { and, eq, gt, sql } from "drizzle-orm";
import { batchGuardWith, runGuarded } from "../../db/db.js";
import { loginLinks, recoveryCodes, userPasswords, userRoles, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { sha256Hex } from "./crypto.js";
import { type IssuedLink, invalidLink, issueLink } from "./links.js";
import { assertNotLoginName, passwordRow } from "./password.service.js";
import { newRecoveryCodes } from "./recovery.service.js";

// The first owner, made from a one-time setup link the server prints (ADR 0018). No default
// password and no email needed.

// "An active owner exists" ends setup for good. A disabled owner does not count.
const NO_ACTIVE_OWNER = sql`NOT EXISTS (SELECT 1 FROM users u JOIN user_roles r ON r.user_id = u.id
  WHERE r.role_id = 'owner' AND u.status = 'active')`;

/** True once the site has an active owner: then no setup link is printed and the setup page is gone. */
export async function hasActiveOwner(deps: Deps): Promise<boolean> {
  const [row] = await deps.db.select({ none: sql<number>`${NO_ACTIVE_OWNER}` }).from(sql`(SELECT 1)`);
  return row?.none === 0;
}

/**
 * A new setup link (30 minutes) while no active owner exists, replacing any older one; null once
 * an owner exists. Returned to the caller only: the command-line tool prints `url` to the
 * operator's terminal. Never write it to a log (logs are kept and shared) or to a page.
 */
export async function createSetupLink(deps: Deps): Promise<IssuedLink | null> {
  if (await hasActiveOwner(deps)) return null;
  return issueLink(deps, null, "setup");
}

async function findSetupLink(deps: Deps, token: string): Promise<string> {
  const [link] = await deps.db
    .select({ id: loginLinks.id })
    .from(loginLinks)
    .where(
      and(
        eq(loginLinks.tokenHash, await sha256Hex(token)),
        eq(loginLinks.purpose, "setup"),
        gt(loginLinks.expiresAt, deps.clock.now()),
      ),
    )
    .limit(1);
  if (!link) throw invalidLink();
  return link.id;
}

/**
 * Uses the setup link: makes the owner with the password and 10 recovery codes, in one batch
 * guarded by "no active owner" and "the link still exists", so two tabs cannot make two owners
 * and the link works once. Returns the codes to show once; the route then signs the owner in.
 */
export async function completeSetup(
  deps: Deps,
  input: SetupInput,
): Promise<{ userId: string; recoveryCodes: string[] }> {
  assertNotLoginName(input.password, { username: input.username, email: input.email ?? null });
  const linkId = await findSetupLink(deps, input.token);
  const userId = deps.ids.newId();
  const now = deps.clock.now();
  const recovery = await newRecoveryCodes(deps, userId);
  const linkLive = sql`EXISTS (SELECT 1 FROM ${loginLinks} WHERE ${loginLinks.id} = ${linkId})`;
  const user = {
    id: userId,
    username: input.username,
    email: input.email ?? null,
    displayName: input.displayName,
  };
  const done = await runGuarded(deps.db, [
    batchGuardWith(deps.db, sql`${NO_ACTIVE_OWNER} AND ${linkLive}`),
    deps.db.delete(loginLinks).where(eq(loginLinks.purpose, "setup")),
    deps.db.insert(users).values({ ...user, createdAt: now }),
    deps.db.insert(userRoles).values({ userId, roleId: "owner" }),
    deps.db.insert(userPasswords).values(await passwordRow(deps, userId, input.password)),
    deps.db.insert(recoveryCodes).values(recovery.row),
    insertAuditRow(
      deps.db,
      auditRow(deps, null, { action: "user.setup_owner", targetType: "user", targetId: userId }),
    ),
  ]);
  if (!done) throw invalidLink();
  return { userId, recoveryCodes: recovery.codes };
}
