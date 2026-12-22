import { type Item, ItemSchema, type PostRevision } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import type { ContentType } from "../../plugins/contract.js";
import { findRevisionSnapshot, listRevisionRows } from "../posts/revisions.repo.js";
import { assertBaseRevision, readAgain } from "../revision-check.js";
import { findUsable } from "./items.rows.js";
import { draftToSave } from "./items.rules.js";
import { getItem, writeDraft } from "./items.service.js";

// Older versions of plugin items (ADR 0079): every save keeps the draft before it, the last 20, as for posts.

/** The versions kept of an item, the newest first: when, by whom, and whether the AI made that change. */
export async function listItemRevisions(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<PostRevision[]> {
  await getItem(deps, actor, type, id);
  return listRevisionRows(deps.db, "item", id);
}

/**
 * Makes an older version the draft again; the draft it replaces becomes a version too, and the live copy
 * stays. People with the type's `edit` permission only. The type's schema and rules hold as for any save:
 * its `serverFields` are the ones stored now, never those of the version, and `serverFieldsOnSave` may drop
 * them (ADR 0080). `baseRevision` as in `saveItemDraft`.
 */
export async function restoreItemRevision(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
  revisionId: string,
  baseRevision?: string,
): Promise<Item> {
  requirePermission(actor, type.edit);
  if (actor.type === "ai") throw new AppError("forbidden", "Only a person brings back an older version");
  const row = await findUsable(deps, type, id);
  assertBaseRevision(row.updatedAt, baseRevision, readAgain("item"));
  const snapshot = await findRevisionSnapshot(deps.db, "item", id, revisionId);
  if (!snapshot) throw new AppError("not_found", "Older version not found");
  const old = ItemSchema.safeParse(snapshot);
  if (!old.success) throw new AppError("internal", "Stored version is not valid");
  const { locale, slug, data } = old.data;
  const message = "This version does not fit the app any more, so it cannot come back";
  const draft = await draftToSave(type, data, row.draft, undefined, message);
  const audit = { action: "restore_revision", meta: { revisionId } };
  return writeDraft(deps, actor, type, row, { locale, slug, draft }, audit);
}
