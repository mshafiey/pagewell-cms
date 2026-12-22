import {
  type GuestAnswer,
  type GuestAnswerInput,
  GuestAnswerInputSchema,
  type GuestAnswerList,
  type PreviewLink,
  type PreviewLinkListQuery,
  PreviewTokenSchema,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps, SecretFreeDeps } from "../../deps.js";
import { noPermission } from "../../permissions/permissions.js";
import type { ContentType } from "../../plugins/contract.js";
import type { PluginRegistry } from "../../plugins/installed.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { safeEqual, sha256Hex } from "../auth/crypto.js";
import { getItem } from "../items/items.service.js";
import { findOpenAnswerLink, insertAnswerOnce, listAnswersOf, listOpenLinks } from "./preview-links.repo.js";
import { findShareTarget } from "./preview-links.targets.js";

// Guest answer links (ADR 0061): a guest preview link that also takes one answer about its draft. The
// secret is the key, as for the preview; the answer ends the link, so a link records at most one answer.

declare module "../../hooks.js" {
  interface HookEvents {
    /** A guest answered through an answer link. The note is the guest's plain text: show it escaped only. */
    "preview_link:answered": GuestAnswerEvent;
  }
}

/** What plugins hear: the answer without the id of the person who made the link. */
export type GuestAnswerEvent = Omit<GuestAnswer, "askedBy">;

/**
 * The answer link with this secret while it is open and its draft still a draft (not live, scheduled,
 * trashed or deleted); null for anything else, so every failure looks the same. At most one query.
 */
export async function openAnswerLink(deps: Pick<Deps, "db" | "clock">, token: string) {
  if (!PreviewTokenSchema.safeParse(token).success) return null;
  const hash = await sha256Hex(token);
  const row = await findOpenAnswerLink(deps.db, hash, deps.clock.now());
  // The lookup is by hash already; the second check keeps a collation or index surprise from matching.
  if (!row || !safeEqual(row.tokenHash, hash)) return null;
  return { id: row.id, kind: row.kind, targetId: row.targetId, locale: row.locale, createdBy: row.createdBy };
}

/**
 * Records the guest's one answer and ends the link, in one batch guarded by the link still being open and
 * its draft still a draft: of two answers sent at once exactly one is kept. Null when the link is wrong,
 * ended, revoked or answered, or its draft is gone, live or trashed. The input is checked first, so a bad
 * answer says nothing about the link.
 */
export async function answerPreviewLink(
  deps: Deps,
  token: string,
  raw: GuestAnswerInput,
): Promise<GuestAnswer | null> {
  const { decision, note } = GuestAnswerInputSchema.parse(raw);
  const link = await openAnswerLink(deps, token);
  if (!link) return null;
  const { createdBy: askedBy, id: linkId, ...about } = link;
  const event: GuestAnswerEvent = {
    id: deps.ids.newId(),
    linkId,
    ...about,
    decision,
    note,
    answeredAt: deps.clock.now(),
  };
  // No person acts here: the row names the link, never the secret or the note.
  const audit = auditRow(deps, null, {
    action: "preview_link.answer",
    targetType: link.kind,
    targetId: link.targetId,
    meta: { link: linkId, decision },
  });
  const row = { ...event, askedBy };
  if (!(await insertAnswerOnce(deps.db, row, [insertAuditRow(deps.db, audit)]))) return null;
  await deps.hooks.emit("preview_link:answered", event);
  return row;
}

/**
 * The newest answers guests sent about one draft (`ANSWERS_SHOWN`; `more` when there are older ones). They
 * stay after the draft goes live. Anyone who may edit it can read them, the AI too (read-only): only making
 * a link is a person's step.
 */
export async function listGuestAnswers(
  deps: Deps,
  actor: Actor,
  query: PreviewLinkListQuery,
  plugins: PluginRegistry = [],
): Promise<GuestAnswerList> {
  const { mayEdit } = await findShareTarget(deps, actor, query.kind, query.id, plugins);
  if (!mayEdit) throw noPermission();
  return listAnswersOf(deps.db, query.kind, query.id);
}

/** An item's open guest links and newest answers, for the plugin that owns its type (ADR 0070). People only. */
export async function itemGuestLinks(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<GuestAnswerList & { links: PreviewLink[] }> {
  if (actor.type === "ai") throw noPermission();
  await getItem(deps, actor, type, id);
  const links = await listOpenLinks(deps.db, "item", id, deps.clock.now());
  return { links, ...(await listAnswersOf(deps.db, "item", id)) };
}
