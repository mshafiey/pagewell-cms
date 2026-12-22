import type { ExportRows, SiteExportFile } from "@pagewell/schemas";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { userRoles, users } from "../../db/schema/index.js";
import { AppError } from "../../errors.js";

// Accounts never come from a file: it could bring in a stranger as owner. What people wrote goes to accounts
// that are here already.

type Account = { id: string; username: string; email: string | null };
type OldUser = { id?: unknown; username?: unknown; email?: unknown };

/** The active accounts, oldest first, and the oldest active owner. */
export async function accountsHere(db: Db): Promise<{ accounts: Account[]; owner: Account }> {
  const rows = await db
    .select({ id: users.id, username: users.username, email: users.email, role: userRoles.roleId })
    .from(users)
    .leftJoin(userRoles, eq(userRoles.userId, users.id))
    .where(eq(users.status, "active"))
    .orderBy(asc(users.createdAt), asc(users.id));
  const owner = rows.find((row) => row.role === "owner");
  if (!owner)
    throw new AppError(
      "conflict",
      "This site has no owner yet. Make the owner account first (pagewell setup-link, then open its link)",
    );
  return { accounts: rows, owner };
}

/**
 * Whose content a person's rows become: the account here with the same username or email, else the owner. Gives
 * every person column its new id, and says how many authors went to the owner.
 */
export function assignAuthors(
  rows: ExportRows,
  old: SiteExportFile["tables"][string],
  { accounts, owner }: { accounts: Account[]; owner: Account },
  notes: string[],
): void {
  const here = new Map<unknown, string>();
  for (const user of old as (OldUser | null)[]) {
    const same = accounts.find(
      (a) => a.username === user?.username || (a.email !== null && a.email === user?.email),
    );
    if (same) here.set(user?.id, same.id);
  }
  const personOf = (id: string) => here.get(id) ?? owner.id;
  const orNobody = (id: string | null) => (id === null ? null : personOf(id));
  const authorIds = new Set([
    ...[...rows.posts, ...rows.pages].map((row) => row.authorId),
    ...rows.items.flatMap((row) => [row.createdBy, row.updatedBy]),
  ]);
  const moved = [...authorIds].filter((id) => !here.has(id) && id !== owner.id).length;
  if (moved > 0)
    notes.push(
      `Accounts are not imported: what ${moved} author(s) without an account here wrote is the owner's`,
    );
  for (const row of [...rows.posts, ...rows.pages]) {
    row.authorId = personOf(row.authorId);
    if (row.reviewNote) row.reviewNote = { ...row.reviewNote, by: personOf(row.reviewNote.by) };
  }
  for (const row of rows.media) row.uploadedBy = personOf(row.uploadedBy);
  for (const row of rows.settings) row.updatedBy = orNobody(row.updatedBy);
  for (const row of rows.business_profile) {
    row.liveUpdatedBy = orNobody(row.liveUpdatedBy);
    row.draftUpdatedBy = orNobody(row.draftUpdatedBy);
  }
  for (const row of rows.items) {
    row.createdBy = personOf(row.createdBy);
    row.updatedBy = personOf(row.updatedBy);
  }
}
