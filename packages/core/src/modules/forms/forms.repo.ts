import {
  MESSAGE_LIST_MAX,
  MessageKindSchema,
  type MessageListQuery,
  type MessageStatus,
  type NewMessageCounts,
} from "@pagewell/schemas";
import { and, count, desc, eq, gte, inArray, or, type SQL, sql } from "drizzle-orm";
import { batchGuardWith, type Db } from "../../db/db.js";
import { formMessages } from "../../db/schema/index.js";

export type MessageRow = typeof formMessages.$inferSelect;

/** Messages from one sender (by IP hash) since a time. One indexed query. */
export async function countMessagesSince(db: Db, ipHash: string, since: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(formMessages)
    .where(and(eq(formMessages.ipHash, ipHash), gte(formMessages.createdAt, since)));
  return row?.n ?? 0;
}

export async function insertMessage(db: Db, row: typeof formMessages.$inferInsert): Promise<void> {
  await db.insert(formMessages).values(row);
}

/** `%`, `_` and `\` typed by a person are plain letters in the search. */
const likeText = (q: string) => `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;

function searchWhere(q: string): SQL | undefined {
  const pattern = likeText(q);
  return or(
    sql`${formMessages.name} LIKE ${pattern} ESCAPE '\\'`,
    sql`${formMessages.email} LIKE ${pattern} ESCAPE '\\'`,
    sql`${formMessages.message} LIKE ${pattern} ESCAPE '\\'`,
  );
}

/** Newest first, one kind, optionally new or done and matching words. One indexed query. */
export async function listMessageRows(db: Db, query: MessageListQuery): Promise<MessageRow[]> {
  const where = and(
    eq(formMessages.kind, query.kind),
    query.status ? eq(formMessages.status, query.status) : undefined,
    query.q ? searchWhere(query.q) : undefined,
  );
  return db
    .select()
    .from(formMessages)
    .where(where)
    .orderBy(desc(formMessages.createdAt))
    .limit(MESSAGE_LIST_MAX);
}

/** How many messages of each kind are new. One indexed query, without the visitors' words. */
export async function countNewMessageRows(db: Db): Promise<NewMessageCounts> {
  const rows = await db
    .select({ kind: formMessages.kind, n: count() })
    .from(formMessages)
    .where(and(inArray(formMessages.kind, MessageKindSchema.options), eq(formMessages.status, "new")))
    .groupBy(formMessages.kind);
  const of = (kind: MessageRow["kind"]) => rows.find((r) => r.kind === kind)?.n ?? 0;
  return { contact: of("contact"), newsletter: of("newsletter") };
}

export async function findMessageKind(db: Db, id: string) {
  const [row] = await db
    .select({ kind: formMessages.kind })
    .from(formMessages)
    .where(eq(formMessages.id, id));
  return row?.kind;
}

/** Batch guard: the message still exists, so its audit row is never written alone. */
export const messageExists = (db: Db, id: string) =>
  batchGuardWith(db, sql`EXISTS (SELECT 1 FROM ${formMessages} WHERE ${formMessages.id} = ${id})`);

export const setMessageStatusStatement = (db: Db, id: string, status: MessageStatus) =>
  db.update(formMessages).set({ status }).where(eq(formMessages.id, id));

export const deleteMessageStatement = (db: Db, id: string) =>
  db.delete(formMessages).where(eq(formMessages.id, id));
