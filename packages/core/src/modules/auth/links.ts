import { and, eq, isNull, lt, or } from "drizzle-orm";
import { loginLinks, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { adminUrlOf } from "../../ports/platform.js";
import { randomToken, sha256Hex } from "./crypto.js";

// One-time links (ADR 0018). The token is in the URL fragment, so browsers never send it in a
// request: access logs, proxies and Referer headers never see it. The admin page reads it and
// posts it back in the body. Only its SHA-256 is stored.

export type LinkPurpose = (typeof loginLinks.$inferInsert)["purpose"];
export type UserLinkPurpose = Exclude<LinkPurpose, "setup">;
/** Who a used link belongs to. */
export type LinkUser = { id: string; username: string; email: string | null };

const MINUTE = 60 * 1000;
export const LINK_LIFETIME_MS: Record<LinkPurpose, number> = {
  login: 15 * MINUTE,
  reset: 15 * MINUTE,
  // Passed on by hand, so it lasts longer than an emailed one.
  owner_reset: 24 * 60 * MINUTE,
  host_reset: 15 * MINUTE,
  external: 10 * MINUTE,
  setup: 30 * MINUTE,
  invite: 72 * 60 * MINUTE,
};
/** Admin screens that read the token. */
const PAGE: Record<LinkPurpose, string> = {
  login: "/login/link",
  external: "/login/link",
  invite: "/login/set-password",
  reset: "/login/set-password",
  owner_reset: "/login/set-password",
  host_reset: "/login/set-password",
  setup: "/setup",
};

export const invalidLink = () => new AppError("unauthenticated", "This link is invalid or has expired");

/** The address of a link: always the configured admin origin, never a request header. */
export function linkUrl(deps: Pick<Deps, "config">, purpose: LinkPurpose, token: string): string {
  const url = new URL(adminUrlOf(deps.config, PAGE[purpose]));
  url.hash = `token=${token}`;
  return url.toString();
}

export type IssuedLink = { token: string; url: string; expiresAt: string };

/**
 * Stores a new link. In the same batch it deletes the user's (or, for setup, every) older link of
 * this purpose and the user's expired links, so at most one link per purpose works at a time.
 */
export async function issueLink(
  deps: Deps,
  userId: string | null,
  purpose: LinkPurpose,
): Promise<IssuedLink> {
  const token = randomToken();
  const now = deps.clock.now();
  const expiresAt = new Date(Date.parse(now) + LINK_LIFETIME_MS[purpose]).toISOString();
  const owner = userId === null ? isNull(loginLinks.userId) : eq(loginLinks.userId, userId);
  const old = or(and(owner, eq(loginLinks.purpose, purpose)), lt(loginLinks.expiresAt, now));
  await deps.db.batch([
    deps.db.delete(loginLinks).where(old),
    deps.db.insert(loginLinks).values({
      id: deps.ids.newId(),
      userId,
      purpose,
      tokenHash: await sha256Hex(token),
      createdAt: now,
      expiresAt,
    }),
  ]);
  return { token, url: linkUrl(deps, purpose, token), expiresAt };
}

/**
 * Uses a user's link once. Unknown, used, expired, wrong purpose or user not active → one answer.
 * `beforeUse` runs first and may throw (for example a bad new password), so the link survives a
 * typo. The row is then deleted (`DELETE … RETURNING`): two parallel requests cannot both pass.
 */
export async function consumeLink<P extends UserLinkPurpose>(
  deps: Deps,
  token: string,
  purposes: readonly P[],
  beforeUse?: (user: LinkUser) => void,
): Promise<LinkUser & { purpose: P }> {
  const [link] = await deps.db
    .select({
      id: loginLinks.id,
      purpose: loginLinks.purpose,
      expiresAt: loginLinks.expiresAt,
      user: { id: users.id, username: users.username, email: users.email },
    })
    .from(loginLinks)
    .innerJoin(users, and(eq(users.id, loginLinks.userId), eq(users.status, "active")))
    .where(eq(loginLinks.tokenHash, await sha256Hex(token)))
    .limit(1);
  const purpose = purposes.find((wanted) => wanted === link?.purpose);
  if (!link || !purpose) throw invalidLink();
  if (link.expiresAt <= deps.clock.now()) throw invalidLink();
  beforeUse?.(link.user);
  const used = await deps.db
    .delete(loginLinks)
    .where(eq(loginLinks.id, link.id))
    .returning({ id: loginLinks.id });
  if (used.length === 0) throw invalidLink();
  return { ...link.user, purpose };
}

/**
 * Ends every one-time link of the user (after a reset or a password change): a sign-in or reset
 * link sent before must not open the account the person just secured.
 */
export async function deleteUserLinks(deps: Deps, userId: string): Promise<void> {
  await deps.db.delete(loginLinks).where(eq(loginLinks.userId, userId));
}

/** Ends the open invite of one person, or of everybody: whoever made an invite may still have it. */
export async function endInvites(deps: Deps, userId?: string): Promise<void> {
  const invites = eq(loginLinks.purpose, "invite");
  await deps.db.delete(loginLinks).where(userId ? and(invites, eq(loginLinks.userId, userId)) : invites);
}
