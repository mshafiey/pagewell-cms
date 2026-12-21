import type { PreviewLink, PreviewTargetKind } from "@pagewell/schemas";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNull,
  lte,
  or,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";
import { type BatchStatement, batchGuardWith, type Db, runGuarded } from "../../db/db.js";
import { guestAnswers, items, pages, posts, previewLinks } from "../../db/schema/index.js";

type Row = typeof previewLinks.$inferSelect;

const columns = {
  id: previewLinks.id,
  kind: previewLinks.kind,
  targetId: previewLinks.targetId,
  locale: previewLinks.locale,
  createdBy: previewLinks.createdBy,
  createdAt: previewLinks.createdAt,
  expiresAt: previewLinks.expiresAt,
  asksAnswer: previewLinks.asksAnswer,
};

/** The draft as the service read it: a link is stored only while the row still has this state. */
export type SeenDraft = { kind: PreviewTargetKind; id: string; status: string; updatedAt: string };

/** True while the draft row still has the status and `updated_at` the service read, and is not trashed. */
function stillAsSeen(db: Db, seen: SeenDraft): SQL {
  if (seen.kind === "item") return itemStillAsSeen(db, seen);
  const t = seen.kind === "post" ? posts : pages;
  return exists(
    db
      .select({ id: t.id })
      .from(t)
      .where(
        and(
          eq(t.id, seen.id),
          eq(t.status, seen.status as "draft"),
          eq(t.updatedAt, seen.updatedAt),
          isNull(t.trashedAt),
        ),
      ),
  );
}

/** An item is a draft while it has no live copy; any save or publish changes its `updated_at`. */
const itemStillAsSeen = (db: Db, seen: SeenDraft) =>
  exists(
    db
      .select({ id: items.id })
      .from(items)
      .where(and(eq(items.id, seen.id), isNull(items.published), eq(items.updatedAt, seen.updatedAt))),
  );

/**
 * A new link, guarded in the same batch by the draft's state: a publish or schedule that ran after the
 * read (and deleted the links) stops the batch, so no link outlives it. Ended links are dropped too.
 * False when the guard stopped it (nothing written).
 */
export function insertPreviewLink(db: Db, row: Row, seen: SeenDraft, also: readonly BatchStatement[]) {
  return runGuarded(db, [
    batchGuardWith(db, stillAsSeen(db, seen)),
    db.delete(previewLinks).where(lte(previewLinks.expiresAt, row.createdAt)),
    db.insert(previewLinks).values(row),
    ...also,
  ]);
}

/** The link with this secret hash while it lasts. One indexed query. */
export async function findOpenLink(db: Db, tokenHash: string, now: string) {
  const [row] = await db
    .select({ ...columns, tokenHash: previewLinks.tokenHash })
    .from(previewLinks)
    .where(and(eq(previewLinks.tokenHash, tokenHash), gt(previewLinks.expiresAt, now)))
    .limit(1);
  return row;
}

export async function findLinkById(db: Db, id: string): Promise<PreviewLink | undefined> {
  const [row] = await db.select(columns).from(previewLinks).where(eq(previewLinks.id, id)).limit(1);
  return row as PreviewLink | undefined;
}

/** The links of one draft that still work, soonest to end first. */
export async function listOpenLinks(db: Db, kind: PreviewTargetKind, targetId: string, now: string) {
  const rows = await db
    .select(columns)
    .from(previewLinks)
    .where(
      and(eq(previewLinks.kind, kind), eq(previewLinks.targetId, targetId), gt(previewLinks.expiresAt, now)),
    )
    .orderBy(asc(previewLinks.expiresAt), asc(previewLinks.id));
  return rows as PreviewLink[];
}

export const deleteLink = (db: Db, id: string) => db.delete(previewLinks).where(eq(previewLinks.id, id));

/** Statement: every link of one draft ends (it went live, or is about to). */
export const deleteLinksOf = (db: Db, kind: PreviewTargetKind, targetId: string) =>
  db.delete(previewLinks).where(and(eq(previewLinks.kind, kind), eq(previewLinks.targetId, targetId)));

/** The states a shared draft may be in. Scheduled counts as live: its links end when it is scheduled. */
export const DRAFT_STATES = ["draft", "in_review"] as const;

/**
 * True while the link's own draft can still be shown: a post or page not live, scheduled or trashed, or an
 * item with no live copy. Correlated with the `preview_links` row of the query it is used in.
 */
const linkTargetIsDraft = (db: Db): SQL => {
  const content = (t: typeof posts | typeof pages) =>
    exists(
      db
        .select({ id: t.id })
        .from(t)
        .where(
          and(eq(t.id, previewLinks.targetId), inArray(t.status, [...DRAFT_STATES]), isNull(t.trashedAt)),
        ),
    );
  const item = exists(
    db
      .select({ id: items.id })
      .from(items)
      .where(and(eq(items.id, previewLinks.targetId), isNull(items.published))),
  );
  return or(
    and(eq(previewLinks.kind, "post"), content(posts)),
    and(eq(previewLinks.kind, "page"), content(pages)),
    and(eq(previewLinks.kind, "item"), item),
  ) as SQL;
};

/** An answer link with this secret hash that is open and whose draft is still a draft. One query. */
export async function findOpenAnswerLink(db: Db, tokenHash: string, now: string) {
  const [row] = await db
    .select({
      id: previewLinks.id,
      kind: previewLinks.kind,
      targetId: previewLinks.targetId,
      locale: previewLinks.locale,
      createdBy: previewLinks.createdBy,
      tokenHash: previewLinks.tokenHash,
    })
    .from(previewLinks)
    .where(
      and(
        eq(previewLinks.tokenHash, tokenHash),
        gt(previewLinks.expiresAt, now),
        eq(previewLinks.asksAnswer, true),
        linkTargetIsDraft(db),
      ),
    )
    .limit(1);
  return row;
}

/**
 * The guest's answer, written only while its link is open and its draft still a draft; the link ends in the
 * same batch. A second answer, or one that a publish, trash or revoke overtook, finds no open link and writes
 * nothing (`link_id` is unique besides). False when stopped.
 */
export function insertAnswerOnce(
  db: Db,
  row: typeof guestAnswers.$inferInsert,
  also: readonly BatchStatement[],
) {
  const open = db
    .select({ id: previewLinks.id })
    .from(previewLinks)
    .where(
      and(eq(previewLinks.id, row.linkId), gt(previewLinks.expiresAt, row.answeredAt), linkTargetIsDraft(db)),
    );
  return runGuarded(db, [
    batchGuardWith(db, exists(open)),
    db.insert(guestAnswers).values(row),
    deleteLink(db, row.linkId),
    ...also,
  ]);
}

/** How many answers of one draft the owner and the AI see: the newest. */
export const ANSWERS_SHOWN = 50;

/** The newest answers of one draft, and whether older ones exist. */
export async function listAnswersOf(db: Db, kind: PreviewTargetKind, targetId: string) {
  const rows = await db
    .select({
      id: guestAnswers.id,
      kind: guestAnswers.kind,
      targetId: guestAnswers.targetId,
      locale: guestAnswers.locale,
      askedBy: guestAnswers.askedBy,
      decision: guestAnswers.decision,
      note: guestAnswers.note,
      answeredAt: guestAnswers.answeredAt,
    })
    .from(guestAnswers)
    .where(and(eq(guestAnswers.kind, kind), eq(guestAnswers.targetId, targetId)))
    .orderBy(desc(guestAnswers.answeredAt), desc(guestAnswers.id))
    .limit(ANSWERS_SHOWN + 1);
  return { answers: rows.slice(0, ANSWERS_SHOWN), more: rows.length > ANSWERS_SHOWN };
}

/** Statements: a draft deleted for good takes its links and its guests' answers with it. */
export const deleteGuestDataOf = (db: Db, kind: PreviewTargetKind, targetIds: SQLWrapper) => [
  db.delete(previewLinks).where(and(eq(previewLinks.kind, kind), inArray(previewLinks.targetId, targetIds))),
  db.delete(guestAnswers).where(and(eq(guestAnswers.kind, kind), inArray(guestAnswers.targetId, targetIds))),
];
