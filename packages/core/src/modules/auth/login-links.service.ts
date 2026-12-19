import { and, eq, gt, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { loginLinks, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { requirePermission } from "../../permissions/permissions.js";
import type { EmailSender } from "../../ports/email.js";
import { manageableUser } from "../users/users.service.js";
import { type NoticeKind, renderEmail } from "./email-templates.js";
import { consumeLink, type IssuedLink, invalidLink, issueLink, type LinkUser } from "./links.js";
import { assertNotLoginName, setFirstPassword, setPassword } from "./password.service.js";
import { finishReset } from "./reset.js";

// Links sent by email (for users who have one), invite links, and setting a password from a link.

/** One requested sign-in or reset email per user and purpose per minute. */
const RESEND_AFTER_MS = 60 * 1000;
const KIND = { login: "magic-link", reset: "password-reset", invite: "invite" } as const;

/** Creates a link and emails it. Returns whether the email went out (never why not). */
export async function sendLoginLink(
  deps: Deps,
  email: EmailSender,
  user: { id: string; email: string },
  purpose: keyof typeof KIND,
): Promise<boolean> {
  const link = await issueLink(deps, user.id, purpose);
  return email.send(renderEmail(KIND[purpose], user.email, link.url));
}

/**
 * "Email me a sign-in link" and "Forgot password?". Sends only to an active user with this email,
 * at most once a minute per purpose. The caller answers the same for any email and runs this
 * after the response, so neither the answer nor its timing tells whether the email is known.
 */
export async function requestLoginLink(
  deps: Deps,
  email: EmailSender,
  address: string,
  purpose: "login" | "reset",
): Promise<void> {
  const since = new Date(Date.parse(deps.clock.now()) - RESEND_AFTER_MS).toISOString();
  const recent = and(
    eq(loginLinks.userId, users.id),
    eq(loginLinks.purpose, purpose),
    gt(loginLinks.createdAt, since),
  );
  const [user] = await deps.db
    .select({
      id: users.id,
      email: users.email,
      recent: sql<number>`EXISTS (SELECT 1 FROM ${loginLinks} WHERE ${recent})`,
    })
    .from(users)
    .where(and(eq(users.email, address.toLowerCase()), eq(users.status, "active")))
    .limit(1);
  // Cooldown: repeated requests cannot flood an inbox or keep replacing the link just sent.
  if (user?.email && !user.recent)
    await sendLoginLink(deps, email, { id: user.id, email: user.email }, purpose);
}

/**
 * An invite link for a user just added (72 hours): returned to the inviter to pass on, and emailed
 * too when the user has an email. A new invite replaces the old one. Only for a user the actor may
 * manage (a lower role), and it works only while the user has no password.
 */
export async function issueInviteLink(
  deps: Deps,
  actor: Actor,
  email: EmailSender,
  userId: string,
): Promise<IssuedLink & { emailed: boolean }> {
  requirePermission(actor, "users:manage");
  const user = await manageableUser(deps, actor, userId);
  const link = await issueLink(deps, user.id, "invite");
  const emailed = user.email ? await email.send(renderEmail("invite", user.email, link.url)) : false;
  return { ...link, emailed };
}

/** Signs in with an email link or an external link. Returns the user; the route then asks for a second factor. */
export async function signInWithLink(
  deps: Deps,
  token: string,
): Promise<LinkUser & { method: "link" | "external" }> {
  const { purpose, ...user } = await consumeLink(deps, token, ["login", "external"]);
  return { ...user, method: purpose === "external" ? "external" : "link" };
}

/**
 * Invite, reset or hosting-reset link + the new password, in one request. An invite only sets a
 * first password (a user who has one gets "invalid link"). A reset ends every session, link and AI
 * app of the person and is audited (ADR 0018). Returns the user id.
 */
export async function setPasswordWithLink(deps: Deps, token: string, password: string): Promise<string> {
  const user = await consumeLink(deps, token, ["invite", "reset", "host_reset"], (u) =>
    assertNotLoginName(password, u),
  );
  if (user.purpose === "invite") {
    if (!(await setFirstPassword(deps, user, password))) throw invalidLink();
    return user.id;
  }
  await setPassword(deps, user, password, null);
  await finishReset(deps, user.id, user.purpose === "reset" ? "email_link" : "hosting");
  return user.id;
}

/** Security notice to the person after a password or sign-in method change. Never throws. */
export function sendAccountNotice(
  deps: Pick<Deps, "config">,
  email: EmailSender,
  to: string,
  kind: NoticeKind,
) {
  return email.send(renderEmail(kind, to, new URL("/admin/account", deps.config.adminOrigin).toString()));
}
