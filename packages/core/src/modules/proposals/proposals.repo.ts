import type { Proposal, ProposalState } from "@pagewell/schemas";
import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { pages, posts, proposals } from "../../db/schema/index.js";

export async function insertProposal(db: Db, row: Proposal): Promise<void> {
  await db.insert(proposals).values(row);
}

export async function findProposal(db: Db, id: string): Promise<Proposal | null> {
  const [row] = await db.select().from(proposals).where(eq(proposals.id, id));
  return row ?? null;
}

/** Newest change first. */
export async function listProposalRows(db: Db, states: ProposalState[], limit: number): Promise<Proposal[]> {
  return db
    .select()
    .from(proposals)
    .where(inArray(proposals.state, states))
    .orderBy(desc(proposals.updatedAt), desc(proposals.id))
    .limit(limit);
}

export async function countWaitingProposals(db: Db): Promise<number> {
  const [row] = await db.select({ n: count() }).from(proposals).where(eq(proposals.state, "waiting"));
  return row?.n ?? 0;
}

/**
 * Moves a proposal on only from one of the `from` states, in one statement, so two clicks (or two people)
 * never both approve it. False when it was not in such a state.
 */
export async function moveProposal(
  db: Db,
  id: string,
  from: ProposalState[],
  set: Partial<Pick<Proposal, "state" | "reply" | "resultId" | "data" | "note" | "updatedAt">>,
  seen?: string,
): Promise<boolean> {
  const rows = await db
    .update(proposals)
    .set(set)
    .where(
      and(
        eq(proposals.id, id),
        inArray(proposals.state, from),
        // `seen`: only the version the person looked at (its `updatedAt`).
        seen ? eq(proposals.updatedAt, seen) : undefined,
      ),
    )
    .returning({ id: proposals.id });
  return rows.length > 0;
}

/** When each of these posts or pages last changed (one in the trash is left out). */
export async function changeTimes(
  db: Db,
  type: "post" | "page",
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const table = type === "post" ? posts : pages;
  const rows = await db
    .select({ id: table.id, updatedAt: table.updatedAt })
    .from(table)
    .where(and(inArray(table.id, ids), isNull(table.trashedAt)));
  return new Map(rows.map((r) => [r.id, r.updatedAt]));
}
