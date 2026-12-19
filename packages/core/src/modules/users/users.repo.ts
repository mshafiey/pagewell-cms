import { type Role, RoleSchema, type User } from "@pagewell/schemas";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { type Db, inIds } from "../../db/db.js";
import { oauthGrants, passkeys, sessions, totpSecrets, userRoles, users } from "../../db/schema/index.js";
import { AppError } from "../../errors.js";

const userColumns = {
  id: users.id,
  username: users.username,
  email: users.email,
  displayName: users.displayName,
  role: userRoles.roleId,
  status: users.status,
  createdAt: users.createdAt,
  lastLoginAt: users.lastLoginAt,
};

// `user_roles.role_id` is plain text (the roles table may hold custom rows one day): check it.
function toUser(row: Omit<User, "role"> & { role: string }): User {
  const role = RoleSchema.safeParse(row.role);
  if (!role.success) throw new AppError("internal", "Unknown role in the database");
  return { ...row, role: role.data };
}

/** Users in id (= creation) order after `afterId`. Returns up to `limit` rows. */
export async function listUserRows(db: Db, limit: number, afterId?: string) {
  const rows = await db
    .select(userColumns)
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .where(afterId ? gt(users.id, afterId) : undefined)
    .orderBy(asc(users.id))
    .limit(limit);
  return rows.map(toUser);
}

export async function findUserRow(db: Db, id: string): Promise<User | undefined> {
  const [row] = await db
    .select(userColumns)
    .from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .where(eq(users.id, id))
    .limit(1);
  return row && toUser(row);
}

/**
 * User + role in one batch (one transaction). Returns false when the username or email is taken:
 * the user insert is skipped, so the role insert finds no user and is skipped too.
 */
export async function insertUserRow(db: Db, user: Omit<User, "lastLoginAt">): Promise<boolean> {
  const { role, ...row } = user;
  const [inserted] = await db.batch([
    db.insert(users).values(row).onConflictDoNothing().returning({ id: users.id }),
    db
      .insert(userRoles)
      .select(sql`SELECT ${user.id}, ${role} WHERE EXISTS (SELECT 1 FROM users WHERE id = ${user.id})`),
  ]);
  return inserted.length > 0;
}

/** False = no such user. */
export async function updateUserName(db: Db, userId: string, displayName: string): Promise<boolean> {
  const rows = await db
    .update(users)
    .set({ displayName })
    .where(eq(users.id, userId))
    .returning({ id: users.id });
  return rows.length > 0;
}

/** Display names by user id (one query), for showing who wrote a post. */
export async function listUserNames(db: Db, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: users.id, displayName: users.displayName })
    .from(users)
    .where(inIds(users.id, [...new Set(ids)]));
  return new Map(rows.map((r) => [r.id, r.displayName]));
}

/** Changes the role only if it is still `from` (the role the rank check read). False = changed meanwhile. */
export async function updateUserRole(db: Db, userId: string, from: Role, to: Role): Promise<boolean> {
  const rows = await db
    .update(userRoles)
    .set({ roleId: to })
    .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, from)))
    .returning({ userId: userRoles.userId });
  return rows.length > 0;
}

/**
 * Disables the user (only while their role is still `role`, the one the rank check read) and
 * revokes every open session in the same batch. False = the role changed meanwhile.
 */
export async function disableUserRow(db: Db, userId: string, role: Role, now: string): Promise<boolean> {
  const stillRole = sql`EXISTS (SELECT 1 FROM user_roles WHERE user_id = ${userId} AND role_id = ${role})`;
  const [disabled] = await db.batch([
    db
      .update(users)
      .set({ status: "disabled" })
      .where(and(eq(users.id, userId), stillRole))
      .returning({ id: users.id }),
    db
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), stillRole)),
    // Their AI apps lose access too: turning the person on again must not bring an app back.
    db
      .update(oauthGrants)
      .set({ revokedAt: now })
      .where(and(eq(oauthGrants.userId, userId), isNull(oauthGrants.revokedAt), stillRole)),
  ]);
  return disabled.length > 0;
}

/**
 * Turns a disabled user on again; false when the row is not disabled (changed meanwhile). AI app
 * grants that are somehow still open are ended first: the person connects their AI again.
 */
export async function enableUserRow(db: Db, userId: string, now: string): Promise<boolean> {
  const [, enabled] = await db.batch([
    db
      .update(oauthGrants)
      .set({ revokedAt: now })
      .where(and(eq(oauthGrants.userId, userId), isNull(oauthGrants.revokedAt))),
    db
      .update(users)
      .set({ status: "active" })
      .where(and(eq(users.id, userId), eq(users.status, "disabled")))
      .returning({ id: users.id }),
  ]);
  return enabled.length > 0;
}

/** Deletes every passkey and the authenticator app of a user in one batch; returns what was removed. */
export async function deleteTwoFactorRows(db: Db, userId: string) {
  const [keys, totp] = await db.batch([
    db.delete(passkeys).where(eq(passkeys.userId, userId)).returning({ id: passkeys.id }),
    db.delete(totpSecrets).where(eq(totpSecrets.userId, userId)).returning({ userId: totpSecrets.userId }),
  ]);
  return { passkeys: keys.length, totp: totp.length > 0 };
}
