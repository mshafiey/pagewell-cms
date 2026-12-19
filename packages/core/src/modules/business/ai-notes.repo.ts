import type { AiNoteStatus } from "@pagewell/schemas";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { aiNotes } from "../../db/schema/index.js";

export type AiNoteRow = typeof aiNotes.$inferSelect;
type TargetType = AiNoteRow["targetType"];

export async function insertAiNote(db: Db, row: AiNoteRow): Promise<void> {
  await db.insert(aiNotes).values(row);
}

/** Open notes oldest first (the AI starts with the oldest); done notes newest first. */
export async function listAiNoteRows(db: Db, status: AiNoteStatus | undefined, limit: number) {
  const order = status === "open" ? asc(aiNotes.createdAt) : desc(aiNotes.createdAt);
  return db
    .select()
    .from(aiNotes)
    .where(status ? eq(aiNotes.status, status) : undefined)
    .orderBy(order, asc(aiNotes.id))
    .limit(limit);
}

export async function findAiNote(db: Db, id: string): Promise<AiNoteRow | null> {
  const [row] = await db.select().from(aiNotes).where(eq(aiNotes.id, id));
  return row ?? null;
}

export async function countOpenAiNotes(db: Db): Promise<number> {
  const [row] = await db.select({ n: count() }).from(aiNotes).where(eq(aiNotes.status, "open"));
  return row?.n ?? 0;
}

/** Only an open note moves to done, so a second call changes nothing. True when it changed. */
export async function markAiNoteDone(db: Db, id: string, at: string, by: string): Promise<boolean> {
  const rows = await db
    .update(aiNotes)
    .set({ status: "done", doneAt: at, doneBy: by })
    .where(and(eq(aiNotes.id, id), eq(aiNotes.status, "open")))
    .returning({ id: aiNotes.id });
  return rows.length > 0;
}

/** The open notes tied to these items are done (the items were sent again). One statement. */
export async function closeNotesOf(db: Db, type: TargetType, ids: string[], at: string, by: string) {
  if (ids.length === 0) return;
  await db
    .update(aiNotes)
    .set({ status: "done", doneAt: at, doneBy: by })
    .where(and(eq(aiNotes.status, "open"), eq(aiNotes.targetType, type), inArray(aiNotes.targetId, ids)));
}

/** Which of these items still have an open note. One query. */
export async function withOpenNotes(db: Db, type: TargetType, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ id: aiNotes.targetId })
    .from(aiNotes)
    .where(and(eq(aiNotes.status, "open"), eq(aiNotes.targetType, type), inArray(aiNotes.targetId, ids)));
  return new Set(rows.flatMap((r) => (r.id ? [r.id] : [])));
}

/** The newest open note tied to one item, or null. */
export async function findOpenNoteText(db: Db, type: TargetType, id: string): Promise<string | null> {
  const [row] = await db
    .select({ text: aiNotes.text })
    .from(aiNotes)
    .where(and(eq(aiNotes.status, "open"), eq(aiNotes.targetType, type), eq(aiNotes.targetId, id)))
    .orderBy(desc(aiNotes.createdAt))
    .limit(1);
  return row?.text ?? null;
}

export async function deleteAiNote(db: Db, id: string): Promise<boolean> {
  const rows = await db.delete(aiNotes).where(eq(aiNotes.id, id)).returning({ id: aiNotes.id });
  return rows.length > 0;
}
