import type { PluginPostDraft } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import type { Actor } from "../actor.js";
import { AppError } from "../errors.js";
import { recordAudit } from "../modules/audit/audit.service.js";
import { createPostDraft } from "../modules/posts/posts.drafts.js";
import type { FormStore, PluginDeps, PluginPublicForm } from "./contract.js";
import { getInboxEntry, needInbox, setInboxStatus, statusColumns, tableOf } from "./inbox.js";

// Inbox entries and post drafts (ADR 0055): each step is one conditional write, so two calls at once
// (two clicks, two AI calls) never both win an entry or link two drafts to it.

const alreadyLinked = () => new AppError("conflict", "This entry already has a post draft");

function checkStatuses(form: FormStore, ...wanted: string[]) {
  const { statuses } = needInbox(form);
  if (wanted.some((s) => !statuses.includes(s)))
    throw new AppError("validation", "Invalid input", { status: ["Not a status of this inbox"] });
}

/**
 * Moves an entry from status `from` to `to` only if it still has `from`: one conditional UPDATE.
 * Null when it no longer has `from` (another call won); nothing is written then. Audited when won.
 */
export async function claimInboxEntry<I>(
  deps: PluginDeps,
  actor: Actor | null,
  form: FormStore<I>,
  id: string,
  claim: { from: string; to: string },
) {
  checkStatuses(form, claim.from, claim.to);
  const won = await deps.db.all<{ id: string }>(
    sql`UPDATE ${tableOf(form)} SET ${statusColumns(deps, form, claim.to)} WHERE id = ${id} AND status = ${claim.from} RETURNING id`,
  );
  const entry = await getInboxEntry(deps, form, id); // a 404 for an entry that does not exist
  if (won.length === 0) return null;
  await recordAudit(deps, actor, { action: "form_entry.status", targetType: form.table, targetId: id });
  return entry;
}

/** Keeps `postId` on an entry that has none yet; false when another post got there first. */
async function linkPost(deps: PluginDeps, form: FormStore, id: string, postId: string) {
  if (!needInbox(form).post) throw new Error(`Form ${form.name} keeps no post id`);
  const kept = await deps.db.all<{ id: string }>(
    sql`UPDATE ${tableOf(form)} SET post_id = ${postId} WHERE id = ${id} AND post_id IS NULL RETURNING id`,
  );
  return kept.length > 0;
}

/**
 * Makes one post draft from an entry that has status `from` and links it: first the entry is claimed
 * (`from` → `to`), so a second call at once gets null and makes no draft; then the draft is made and its
 * id kept on the entry. When the draft is refused, the entry goes back to `from` and the error is thrown.
 */
export async function draftFromInboxEntry<I>(
  deps: PluginDeps,
  actor: Actor,
  form: FormStore<I>,
  id: string,
  step: { from: string; to: string; draft: (data: I) => PluginPostDraft },
) {
  if (step.from === step.to) throw new Error("draftFromInboxEntry needs two different statuses");
  const claimed = await claimInboxEntry(deps, actor, form, id, step);
  if (!claimed) return null;
  try {
    if (claimed.postId) throw alreadyLinked();
    const post = await createPostDraft(deps, actor, step.draft(claimed.data));
    if (!(await linkPost(deps, form, id, post.id))) throw alreadyLinked();
    return { ...claimed, postId: post.id };
  } catch (error) {
    await claimInboxEntry(deps, actor, form, id, { from: step.to, to: step.from });
    throw error;
  }
}

/** The admin's "Make a post draft": one post per entry, then the inbox's `post.status`. */
export async function entryToPost<I>(
  deps: PluginDeps,
  actor: Actor,
  form: FormStore<I>,
  def: PluginPublicForm<I>,
  id: string,
) {
  const post = def.inbox?.post;
  if (!post) throw new AppError("not_found", "Not found");
  const entry = await getInboxEntry(deps, form, id);
  if (entry.postId) throw alreadyLinked();
  const draft = await createPostDraft(deps, actor, post.draft(entry.data));
  // Two clicks at once: only the first keeps its post; the second draft stays a harmless draft.
  if (!(await linkPost(deps, form, id, draft.id))) throw alreadyLinked();
  return setInboxStatus(deps, actor, form, id, post.status);
}
