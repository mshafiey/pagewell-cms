import {
  type GuestAnswer,
  type GuestAnswerInput,
  GuestAnswerInputSchema,
  type PreviewLinkListQuery,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import type { PluginRegistry } from "../../plugins/installed.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { insertAnswerOnce, listAnswersOf } from "./preview-links.repo.js";
import { openPreviewLink } from "./preview-links.service.js";
import { findShareTarget } from "./preview-links.targets.js";

// Guest answer links (ADR 0061): a guest preview link that also takes one answer about its draft. The
// secret is the key, as for the preview; the answer ends the link, so a link records at most one answer.

declare module "../../hooks.js" {
  interface HookEvents {
    /** A guest answered through an answer link. The note is plain text: show it escaped only. */
    "preview_link:answered": GuestAnswer;
  }
}

/** The answer link with this secret while it is open; null for anything else, so every failure looks the same. */
export async function openAnswerLink(deps: Pick<Deps, "db" | "clock">, token: string) {
  const link = await openPreviewLink(deps, token);
  return link?.answer ? link : null;
}

/**
 * Records the guest's one answer and ends the link, in one batch guarded by the link still being open: of
 * two answers sent at once exactly one is kept. Null when the link is wrong, ended, revoked or answered.
 * The input is checked first, so a bad answer says nothing about the link.
 */
export async function answerPreviewLink(
  deps: Deps,
  token: string,
  raw: GuestAnswerInput,
): Promise<GuestAnswer | null> {
  const { decision, note } = GuestAnswerInputSchema.parse(raw);
  const link = await openAnswerLink(deps, token);
  if (!link) return null;
  const answer: GuestAnswer = {
    id: deps.ids.newId(),
    kind: link.kind,
    targetId: link.targetId,
    locale: link.locale,
    askedBy: link.createdBy,
    decision,
    note,
    answeredAt: deps.clock.now(),
  };
  // No person acts here: the row names the link, never the secret or the note.
  const audit = auditRow(deps, null, {
    action: "preview_link.answer",
    targetType: link.kind,
    targetId: link.targetId,
    meta: { link: link.id, decision },
  });
  if (!(await insertAnswerOnce(deps.db, link.id, answer, [insertAuditRow(deps.db, audit)]))) return null;
  await deps.hooks.emit("preview_link:answered", answer);
  return answer;
}

/**
 * The answers guests sent about one draft, newest first; they stay after the draft goes live. Anyone who
 * may edit it can read them, the AI too (read-only): only making a link is a person's step.
 */
export async function listGuestAnswers(
  deps: Deps,
  actor: Actor,
  query: PreviewLinkListQuery,
  plugins: PluginRegistry = [],
): Promise<GuestAnswer[]> {
  const { mayEdit } = await findShareTarget(deps, actor, query.kind, query.id, plugins);
  if (!mayEdit) throw new AppError("forbidden", "You do not have permission to do this");
  return listAnswersOf(deps.db, query.kind, query.id);
}
