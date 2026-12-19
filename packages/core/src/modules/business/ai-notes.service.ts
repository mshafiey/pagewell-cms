import {
  AI_NOTES_OPEN_MAX,
  type AiNote,
  type AiNoteListQuery,
  type AiNoteTargetType,
  CreateAiNoteInputSchema,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import {
  type AiNoteRow,
  closeNotesOf,
  countOpenAiNotes,
  deleteAiNote,
  findAiNote,
  insertAiNote,
  listAiNoteRows,
  markAiNoteDone,
} from "./ai-notes.repo.js";

declare module "../../hooks.js" {
  interface HookEvents {
    "ai_note:changed": { id: string; change: "added" | "done" | "removed"; by: string };
  }
}

const LIST_LIMIT = 100;

/** The profile draft as a note target (there is only one draft). */
export const PROFILE_DRAFT = "draft";

export type NoteTarget = { type: AiNoteTargetType; id: string };

const toNote = ({ doneBy: _, ...row }: AiNoteRow): AiNote => row;

async function record(deps: Deps, actor: Actor, id: string, change: "added" | "done" | "removed") {
  await recordAudit(deps, actor, { action: `ai_note.${change}`, targetType: "ai_note", targetId: id });
  await deps.hooks.emit("ai_note:changed", { id, change, by: actor.userId });
}

function newNote(deps: Deps, actor: Actor, text: string, type: AiNoteTargetType, id: string | null) {
  return {
    id: deps.ids.newId(),
    text,
    targetType: type,
    targetId: id,
    status: "open",
    createdBy: actor.userId,
    createdAt: deps.clock.now(),
    doneAt: null,
    doneBy: null,
  } satisfies AiNoteRow;
}

export async function listAiNotes(deps: Deps, actor: Actor, query: AiNoteListQuery = {}): Promise<AiNote[]> {
  requirePermission(actor, "ai_notes:read");
  return (await listAiNoteRows(deps.db, query.status, LIST_LIMIT)).map(toNote);
}

/** A person leaves a note for the AI (the AI has no `ai_notes:create`). */
export async function addAiNote(deps: Deps, actor: Actor, input: unknown): Promise<AiNote> {
  requirePermission(actor, "ai_notes:create");
  const parsed = CreateAiNoteInputSchema.parse(input);
  if ((await countOpenAiNotes(deps.db)) >= AI_NOTES_OPEN_MAX) {
    throw new AppError("conflict", `At most ${AI_NOTES_OPEN_MAX} notes can wait at once`);
  }
  const row = newNote(deps, actor, parsed.text, parsed.targetType, parsed.targetId ?? null);
  await insertAiNote(deps.db, row);
  await record(deps, actor, row.id, "added");
  return toNote(row);
}

/**
 * A person sent a waiting item back with a note: it becomes an open AI note tied to the item,
 * so the AI finds it with the other notes. The caller has checked the right to send back. Not
 * counted against the open-note limit: the owner must always be able to say no.
 */
export async function noteSentBack(deps: Deps, actor: Actor, target: NoteTarget, text: string) {
  const row = newNote(deps, actor, text, target.type, target.id);
  await insertAiNote(deps.db, row);
  await record(deps, actor, row.id, "added");
}

/** The items were sent again, so the notes they were sent back with are done. */
export function closeNotesFor(deps: Deps, actor: Actor, type: AiNoteTargetType, ids: string[]) {
  return closeNotesOf(deps.db, type, ids, deps.clock.now(), actor.userId);
}

/**
 * The AI (or a person) marks a note done once the draft is made; twice changes nothing.
 * `ai_notes:edit` is AI-safe only because this is its one use: an edit of a note's text must
 * use `requireHumanPermission`, so the AI can never rewrite the owner's words.
 */
export async function finishAiNote(deps: Deps, actor: Actor, id: string): Promise<AiNote> {
  requirePermission(actor, "ai_notes:edit");
  if (await markAiNoteDone(deps.db, id, deps.clock.now(), actor.userId)) {
    await record(deps, actor, id, "done");
  }
  const note = await findAiNote(deps.db, id);
  if (!note) throw new AppError("not_found", "Note not found");
  return toNote(note);
}

export async function removeAiNote(deps: Deps, actor: Actor, id: string): Promise<void> {
  requirePermission(actor, "ai_notes:delete");
  if (!(await deleteAiNote(deps.db, id))) throw new AppError("not_found", "Note not found");
  await record(deps, actor, id, "removed");
}
