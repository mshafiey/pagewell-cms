import type { ResetMethod, SecurityNotice } from "@pagewell/schemas";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { auditLog, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";

/** The audit action of every password reset (ADR 0018). */
export const RESET_ACTION = "auth.password_reset";

const RESET_METHODS: readonly string[] = [
  "email_link",
  "recovery_code",
  "owner_link",
  "hosting",
] satisfies ResetMethod[];

/**
 * The newest reset since the person's last sign-in, or null. Read before the sign-in is saved, so
 * the notice shows once: at the first sign-in after the reset. One query.
 */
export async function pendingNotice(deps: Deps, userId: string): Promise<SecurityNotice | null> {
  const lastLogin = sql`coalesce((SELECT ${users.lastLoginAt} FROM ${users} WHERE ${users.id} = ${userId}), '')`;
  const [row] = await deps.db
    .select({ at: auditLog.createdAt, meta: auditLog.meta })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.targetType, "user"),
        eq(auditLog.targetId, userId),
        eq(auditLog.action, RESET_ACTION),
        gt(auditLog.createdAt, lastLogin),
      ),
    )
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(1);
  const method = row?.meta?.method;
  if (!row || typeof method !== "string" || !RESET_METHODS.includes(method)) return null;
  return { kind: "password_reset", method: method as ResetMethod, at: row.at };
}
