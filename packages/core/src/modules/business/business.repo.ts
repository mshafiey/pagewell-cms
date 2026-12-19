import { type BusinessProfile, EMPTY_BUSINESS_PROFILE } from "@pagewell/schemas";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { businessProfile } from "../../db/schema/index.js";

const ROW = 1;

export type AiFactsRow = { live: string | null; draft: number | null; open: number };

/** The live profile, whether a draft waits for a person, and the open note count, in one query. */
export async function findAiFactsRow(db: Db): Promise<AiFactsRow | null> {
  const [row] = await db.all<AiFactsRow>(sql`
    SELECT (SELECT live FROM business_profile WHERE id = 1) AS live,
           (SELECT draft IS NOT NULL FROM business_profile WHERE id = 1)
             AND NOT EXISTS (SELECT 1 FROM ai_notes WHERE status = 'open' AND target_type = 'profile'
                             AND target_id = 'draft') AS draft,
           (SELECT count(*) FROM ai_notes WHERE status = 'open') AS open`);
  return row ?? null;
}

export async function findProfileRow(db: Db) {
  const [row] = await db.select().from(businessProfile).where(eq(businessProfile.id, ROW));
  return row ?? null;
}

async function upsert(db: Db, set: Partial<typeof businessProfile.$inferInsert>) {
  await db
    .insert(businessProfile)
    .values({ id: ROW, live: EMPTY_BUSINESS_PROFILE, ...set })
    .onConflictDoUpdate({ target: businessProfile.id, set });
}

const NO_DRAFT = { draft: null, draftUpdatedAt: null, draftUpdatedBy: null };

export const writeLive = (db: Db, live: BusinessProfile, at: string, by: string) =>
  upsert(db, { live, liveUpdatedAt: at, liveUpdatedBy: by });

/** Approve: the draft becomes live and is cleared, in one statement. */
export const writeApproved = (db: Db, live: BusinessProfile, at: string, by: string) =>
  upsert(db, { live, liveUpdatedAt: at, liveUpdatedBy: by, ...NO_DRAFT });

export const writeDraft = (db: Db, draft: BusinessProfile, at: string, by: string) =>
  upsert(db, { draft, draftUpdatedAt: at, draftUpdatedBy: by });

export const clearDraft = (db: Db) => upsert(db, NO_DRAFT);
