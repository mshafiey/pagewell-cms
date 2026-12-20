import {
  type CreatedPreviewLink,
  type CreatePreviewLinkInput,
  CreatePreviewLinkInputSchema,
  GUEST_PREVIEW_PREFIX,
  type Page,
  type Post,
  type PreviewLink,
  type PreviewLinkListQuery,
  type PreviewTargetKind,
  PreviewTokenSchema,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { can } from "../../permissions/permissions.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow, recordAudit } from "../audit/audit.service.js";
import { randomToken, safeEqual, sha256Hex } from "../auth/crypto.js";
import { findPage } from "../pages/pages.repo.js";
import { findPost } from "../posts/posts.repo.js";
import { canEditPost } from "../posts/posts.service.js";
import { PREVIEWABLE } from "./preview-links.end.js";
import {
  deleteLink,
  findLinkById,
  findOpenLink,
  insertPreviewLink,
  listOpenLinks,
} from "./preview-links.repo.js";

// Guest preview links (ADR 0041): a person with edit rights shares one draft with someone who is not
// signed in. The link's secret is the key; only its SHA-256 is stored. People only: the AI writes
// drafts, the owner decides who sees them, so every call here refuses an AI actor.

const DAY_MS = 24 * 60 * 60 * 1000;

function requirePerson(actor: Actor): void {
  if (actor.type === "ai") {
    throw new AppError("forbidden", "Only a person can share a preview. Ask the owner to share it.");
  }
}

async function findTarget(deps: Deps, kind: PreviewTargetKind, id: string): Promise<Post | Page | undefined> {
  return kind === "post" ? findPost(deps.db, id) : findPage(deps.db, id);
}

const mayEdit = (actor: Actor, kind: PreviewTargetKind, target: Post | Page | undefined) =>
  kind === "post"
    ? target
      ? canEditPost(actor, target as Post)
      : can(actor, "posts:edit")
    : can(actor, "pages:edit");

/** The draft, when this person may edit it; else `forbidden` or `not_found`. */
async function editableTarget(deps: Deps, actor: Actor, kind: PreviewTargetKind, id: string) {
  requirePerson(actor);
  const target = await findTarget(deps, kind, id);
  if (!mayEdit(actor, kind, target)) throw new AppError("forbidden", "You do not have permission to do this");
  if (!target) throw new AppError("not_found", "This draft does not exist");
  return target;
}

/** A new link to one draft. The address is in the answer this one time; it cannot be read again. */
export async function createPreviewLink(
  deps: Deps,
  actor: Actor,
  raw: CreatePreviewLinkInput,
): Promise<CreatedPreviewLink> {
  const input = CreatePreviewLinkInputSchema.parse(raw);
  const target = await editableTarget(deps, actor, input.kind, input.id);
  if (!PREVIEWABLE.has(target.status) || target.trashedAt) {
    throw new AppError(
      "conflict",
      "Only a draft can be shared. This one is live, scheduled or in the trash.",
    );
  }
  if (!target.translations.some((t) => t.locale === input.locale)) {
    throw new AppError("validation", "The draft has no text in this language", { locale: ["Not written"] });
  }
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
  };
  const audit = auditRow(deps, actor, {
    action: "preview_link.create",
    targetType: input.kind,
    targetId: target.id,
    meta: { link: link.id, days: input.days },
  });
  const seen = { kind: input.kind, id: target.id, status: target.status, updatedAt: target.updatedAt };
  const row = { ...link, tokenHash: await sha256Hex(token) };
  if (!(await insertPreviewLink(deps.db, row, seen, [insertAuditRow(deps.db, audit)]))) {
    throw new AppError(
      "conflict",
      "This draft changed while you shared it (it may be live now). Open it again and share.",
    );
  }
  return { link, path: `${GUEST_PREVIEW_PREFIX}${token}` };
}

/** The links of one draft that still work. People with edit rights only; the AI gets none. */
export async function listPreviewLinks(
  deps: Deps,
  actor: Actor,
  query: PreviewLinkListQuery,
): Promise<PreviewLink[]> {
  await editableTarget(deps, actor, query.kind, query.id);
  return listOpenLinks(deps.db, query.kind, query.id, deps.clock.now());
}

/** Ends one link now. A link that is already gone counts as ended. */
export async function revokePreviewLink(deps: Deps, actor: Actor, linkId: string): Promise<void> {
  requirePerson(actor);
  const link = await findLinkById(deps.db, linkId);
  if (!link) return;
  const target = await findTarget(deps, link.kind, link.targetId);
  if (!mayEdit(actor, link.kind, target))
    throw new AppError("forbidden", "You do not have permission to do this");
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
