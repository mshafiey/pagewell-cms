import type { AiNoteStatus } from "@pagewell/schemas";
import { and, asc, count, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { aiNotes, items } from "../../db/schema/index.js";

export type AiNoteRow = typeof aiNotes.$inferSelect;
type TargetType = AiNoteRow["targetType"];

export async function insertAiNote(db: Db, row: AiNoteRow): Promise<void> {
  await db.insert(aiNotes).values(row);
}

/** Open notes oldest first (the AI starts with the oldest); done notes newest first. With the item it is about. */
export async function listAiNoteRows(db: Db, status: AiNoteStatus | undefined, limit: number) {
  const order = status === "open" ? asc(aiNotes.createdAt) : desc(aiNotes.createdAt);
  return db
    .select({ note: aiNotes, item: { type: items.type, locale: items.locale, slug: items.slug } })
    .from(aiNotes)
    .leftJoin(items, and(eq(aiNotes.targetType, "item"), eq(items.id, aiNotes.targetId)))
    .where(status ? eq(aiNotes.status, status) : undefined)
    .orderBy(order, asc(aiNotes.id))
    .limit(limit);
}

export async function findAiNote(db: Db, id: string): Promise<AiNoteRow | null> {
  const [row] = await db.select().from(aiNotes).where(eq(aiNotes.id, id));
  return row ?? null;
}

/** Notes on plugin items are counted apart from all others: many works to improve never block a note for the site. */
export async function countOpenAiNotes(db: Db, onItems: boolean): Promise<number> {
  const kind = onItems ? eq(aiNotes.targetType, "item") : ne(aiNotes.targetType, "item");
  const [row] = await db
    .select({ n: count() })
    .from(aiNotes)
    .where(and(eq(aiNotes.status, "open"), kind));
  return row?.n ?? 0;
}

/** True when the item exists and is not in the trash. */
export async function isUsableItem(db: Db, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.id, id), isNull(items.trashedAt)));
  return row !== undefined;
}

const openOnItem = (itemId: string) =>
  and(eq(aiNotes.status, "open"), eq(aiNotes.targetType, "item"), eq(aiNotes.targetId, itemId));

/** The open note of a plugin item, or null. */
export async function findOpenItemNote(db: Db, itemId: string): Promise<AiNoteRow | null> {
  const [row] = await db
    .select()
    .from(aiNotes)
    .where(openOnItem(itemId))
    .orderBy(desc(aiNotes.createdAt), desc(aiNotes.id))
    .limit(1);
  return row ?? null;
}

/** Changes the text of a note that is still open. True when it changed. */
export async function rewordOpenNote(db: Db, id: string, text: string): Promise<boolean> {
  const rows = await db
    .update(aiNotes)
    .set({ text })
    .where(and(eq(aiNotes.id, id), eq(aiNotes.status, "open")))
    .returning({ id: aiNotes.id });
  return rows.length > 0;
}

/** For the batch that moves an item to the trash: nobody works on its note any more. */
export function closeItemNote(db: Db, itemId: string, at: string, by: string) {
  return db.update(aiNotes).set({ status: "done", doneAt: at, doneBy: by }).where(openOnItem(itemId));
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
