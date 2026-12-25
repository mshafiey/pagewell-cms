import {
  type CreatedPreviewLink,
  type CreatePreviewLinkInput,
  CreatePreviewLinkInputSchema,
  GUEST_ANSWER_PREFIX,
  GUEST_PREVIEW_PREFIX,
  type PreviewLink,
  type PreviewLinkListQuery,
  type PreviewTargetKind,
  PreviewTokenSchema,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { noPermission } from "../../permissions/permissions.js";
import type { PluginRegistry } from "../../plugins/installed.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow, recordAudit } from "../audit/audit.service.js";
import { randomToken, safeEqual, sha256Hex } from "../auth/crypto.js";
import {
  deleteLink,
  findLinkById,
  findOpenLink,
  insertPreviewLink,
  listOpenLinks,
} from "./preview-links.repo.js";
import { findShareTarget } from "./preview-links.targets.js";

// Guest preview links (ADR 0041): a person with edit rights shares one draft with someone who is not
// signed in. The link's secret is the key; only its SHA-256 is stored. People only: the AI writes
// drafts, the owner decides who sees them, so every call here refuses an AI actor. An answer link also takes
// one answer from the guest (ADR 0061, `preview-links.answer.ts`).

const DAY_MS = 24 * 60 * 60 * 1000;

function requirePerson(actor: Actor): void {
  if (actor.type === "ai") {
    throw new AppError("forbidden", "Only a person can share a preview. Ask the owner to share it.");
  }
}

/** The draft, when this person may edit it; else `forbidden` or `not_found`. */
async function editableTarget(
  deps: Deps,
  actor: Actor,
  kind: PreviewTargetKind,
  id: string,
  plugins: PluginRegistry,
) {
  requirePerson(actor);
  const { target, mayEdit } = await findShareTarget(deps, actor, kind, id, plugins);
  if (!mayEdit) throw noPermission();
  if (!target) throw new AppError("not_found", "This draft does not exist");
  return target;
}

/** The draft as `editableTarget` found it, when a link to it may be made in this language; else it throws. */
async function shareableTarget(
  deps: Deps,
  actor: Actor,
  input: { kind: PreviewTargetKind; id: string; locale: string; asksAnswer: boolean },
  plugins: PluginRegistry,
) {
  const target = await editableTarget(deps, actor, input.kind, input.id, plugins);
  if (target.refused) throw new AppError("conflict", target.refused);
  if (!target.draft) {
    throw new AppError(
      "conflict",
      "Only a draft can be shared. This one has no change to show, is scheduled or is in the trash.",
    );
  }
  if (target.live && input.asksAnswer) {
    throw new AppError(
      "conflict",
      "A link that asks for an answer is only for an item that was not live yet.",
    );
  }
  if (!target.locales.includes(input.locale)) {
    throw new AppError("validation", "The draft has no text in this language", { locale: ["Not written"] });
  }
  return target;
}

/**
 * A new link to one draft. The address is in the answer this one time; it cannot be read again.
 * `plugins`: the installed plugins, whose content types with a public page can be shared too.
 */
export async function createPreviewLink(
  deps: Deps,
  actor: Actor,
  raw: CreatePreviewLinkInput,
  plugins: PluginRegistry = [],
): Promise<CreatedPreviewLink> {
  const input = CreatePreviewLinkInputSchema.parse(raw);
  const target = await shareableTarget(deps, actor, input, plugins);
  const token = randomToken();
  const now = deps.clock.now();
  const link: PreviewLink = {
    id: deps.ids.newId(),
    kind: input.kind,
    targetId: target.id,
    locale: input.locale,
    createdBy: actor.userId,
    createdAt: now,
    expiresAt: new Date(Date.parse(now) + input.days * DAY_MS).toISOString(),
    asksAnswer: input.asksAnswer,
  };
  const audit = auditRow(deps, actor, {
    action: "preview_link.create",
    targetType: input.kind,
    targetId: target.id,
    meta: { link: link.id, days: input.days, asksAnswer: input.asksAnswer },
  });
  const seen = { kind: input.kind, id: target.id, status: target.status, updatedAt: target.updatedAt };
  const row = { ...link, tokenHash: await sha256Hex(token) };
  if (!(await insertPreviewLink(deps.db, row, seen, [insertAuditRow(deps.db, audit)]))) {
    throw new AppError(
      "conflict",
      "This draft changed while you shared it (it may be live now). Open it again and share.",
    );
  }
  return { link, path: `${link.asksAnswer ? GUEST_ANSWER_PREFIX : GUEST_PREVIEW_PREFIX}${token}` };
}

/** The links of one draft that still work. People with edit rights only; the AI gets none. */
export async function listPreviewLinks(
  deps: Deps,
  actor: Actor,
  query: PreviewLinkListQuery,
  plugins: PluginRegistry = [],
): Promise<PreviewLink[]> {
  await editableTarget(deps, actor, query.kind, query.id, plugins);
  return listOpenLinks(deps.db, query.kind, query.id, deps.clock.now());
}

/** Ends one link now. A link that is already gone counts as ended. */
export async function revokePreviewLink(
  deps: Deps,
  actor: Actor,
  linkId: string,
  plugins: PluginRegistry = [],
): Promise<void> {
  requirePerson(actor);
  const link = await findLinkById(deps.db, linkId);
  if (!link) return;
  const { mayEdit } = await findShareTarget(deps, actor, link.kind, link.targetId, plugins);
  if (!mayEdit) throw noPermission();
  await deleteLink(deps.db, link.id);
  await recordAudit(deps, actor, {
    action: "preview_link.revoke",
    targetType: link.kind,
    targetId: link.targetId,
    meta: { link: link.id },
  });
}

/**
 * What a guest link points at while it lasts; null for anything else (malformed, unknown, ended), so the
 * caller answers every failure the same. No permission check: the secret is the key. At most one query.
 */
export async function openPreviewLink(deps: Pick<Deps, "db" | "clock">, token: string) {
  if (!PreviewTokenSchema.safeParse(token).success) return null;
  const hash = await sha256Hex(token);
  const row = await findOpenLink(deps.db, hash, deps.clock.now());
  // The lookup is by hash already; the second check keeps a collation or index surprise from matching.
  if (!row || !safeEqual(row.tokenHash, hash)) return null;
  return { kind: row.kind, targetId: row.targetId, locale: row.locale };
}
