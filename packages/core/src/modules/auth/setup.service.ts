import { EmailSchema, type SetupInput } from "@pagewell/schemas";
import { and, eq, gt, sql } from "drizzle-orm";
import { batchGuardWith, runGuarded } from "../../db/db.js";
import { loginLinks, recoveryCodes, userPasswords, userRoles, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import type { EmailSender } from "../../ports/email.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { sha256Hex } from "./crypto.js";
import { renderEmail } from "./email-templates.js";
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

/** A new setup email replaces the link before it, so a stranger cannot end the owner's link every minute. */
const SETUP_EMAIL_AGAIN_MS = 5 * 60 * 1000;

/** The owner's address from the operator's settings, or null when there is none that works. */
function ownerEmailOf(deps: Deps): string | null {
  const parsed = EmailSchema.safeParse(deps.config.ownerEmail);
  return parsed.success ? parsed.data : null;
}

/**
 * "Send me the setup link": emails it to the owner address in the operator's settings, while the site has
 * no active owner. The caller answers the same in every case and runs this after the response.
 */
export async function emailSetupLink(deps: Deps, email: EmailSender): Promise<void> {
  const to = ownerEmailOf(deps);
  if (!to) return deps.log.error("setup email skipped: the owner's address is missing or invalid");
  const since = new Date(Date.parse(deps.clock.now()) - SETUP_EMAIL_AGAIN_MS).toISOString();
  const [recent] = await deps.db
    .select({ id: loginLinks.id })
    .from(loginLinks)
    .where(and(eq(loginLinks.purpose, "setup"), gt(loginLinks.createdAt, since)))
    .limit(1);
  if (recent) return;
  const link = await createSetupLink(deps);
  if (link) await email.send(renderEmail("invite", to, link.url));
}

/** The owner's address for the new account. A disabled account may still hold it: then the new one has none. */
async function freeOwnerEmail(deps: Deps): Promise<string | null> {
  const email = ownerEmailOf(deps);
  if (!email) return null;
  const [taken] = await deps.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  return taken ? null : email;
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
 * and the link works once. Without an email in the form, the owner gets the address of the operator's
 * settings, so sign-in and reset links reach them. Returns the codes to show once; the route then signs the owner in.
 */
export async function completeSetup(
  deps: Deps,
  input: SetupInput,
): Promise<{ userId: string; recoveryCodes: string[] }> {
  const email = input.email ?? (await freeOwnerEmail(deps));
  assertNotLoginName(input.password, { username: input.username, email });
  const linkId = await findSetupLink(deps, input.token);
  const userId = deps.ids.newId();
  const now = deps.clock.now();
  const recovery = await newRecoveryCodes(deps, userId);
  const linkLive = sql`EXISTS (SELECT 1 FROM ${loginLinks} WHERE ${loginLinks.id} = ${linkId})`;
  const user = {
    id: userId,
    username: input.username,
    email,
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
