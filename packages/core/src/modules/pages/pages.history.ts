import { CreatePageInputSchema, type PostRevision } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { findRevisionSnapshot, listRevisionRows } from "../posts/revisions.repo.js";
import { assertBaseRevision, readAgain } from "../revision-check.js";
import { trashPageDraft, untrashPage } from "./pages.repo.js";
import {
  changedMeanwhile,
  getEditable,
  getLive,
  requireDraftOrPublisher,
  saveContent,
} from "./pages.save.js";

// Undo for pages: the trash and earlier versions.

/** Only unpublished pages go to the trash, so a live page never vanishes by one click. */
export async function trashPage(deps: Deps, actor: Actor, id: string): Promise<void> {
  requirePermission(actor, "pages:delete");
  const page = await getLive(deps, id);
  if (page.trashedAt) return;
  if (page.status === "scheduled" || page.status === "published") {
    throw new AppError("conflict", "Move the page back to draft before trashing it");
  }
  if (!(await trashPageDraft(deps.db, id, deps.clock.now()))) throw changedMeanwhile();
  await recordAudit(deps, actor, { action: "page.trash", targetType: "page", targetId: id });
}

export async function restorePage(deps: Deps, actor: Actor, id: string): Promise<void> {
  requirePermission(actor, "pages:delete");
  const page = await getLive(deps, id);
  if (!page.trashedAt) return;
  await untrashPage(deps.db, id, deps.clock.now());
  await recordAudit(deps, actor, { action: "page.restore", targetType: "page", targetId: id });
}

export async function listPageRevisions(deps: Deps, actor: Actor, id: string): Promise<PostRevision[]> {
  requirePermission(actor, "pages:read");
  await getLive(deps, id);
  return listRevisionRows(deps.db, "page", id);
}

/**
 * Puts an old revision back as the current content. The current content becomes a revision too.
 * `baseRevision` as in `updatePage`: a save the caller did not see is never replaced.
 */
export async function restorePageRevision(
  deps: Deps,
  actor: Actor,
  id: string,
  revisionId: string,
  baseRevision?: string,
) {
  const page = await getEditable(deps, actor, id);
  requireDraftOrPublisher(actor, page);
  assertBaseRevision(page.updatedAt, baseRevision, readAgain("page"));
  const snapshot = await findRevisionSnapshot(deps.db, "page", id, revisionId);
  if (!snapshot) throw new AppError("not_found", "Revision not found");
  const content = CreatePageInputSchema.safeParse(snapshot);
  if (!content.success) throw new AppError("internal", "Stored revision is not valid");
  return saveContent(deps, actor, page, content.data, "page.restore_revision");
}
