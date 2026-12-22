import {
  BusinessAiDraftSchema,
  BusinessDraftActionSchema,
  BusinessDraftEditSchema,
  BusinessDraftSendBackSchema,
  type BusinessProfile,
  BusinessProfileSchema,
  type BusinessProfileView,
  EMPTY_BUSINESS_PROFILE,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { requireHumanPermission } from "../site-changed.js";
import { findOpenNoteText } from "./ai-notes.repo.js";
import { closeNotesFor, noteSentBack, PROFILE_DRAFT } from "./ai-notes.service.js";
import { clearDraft, findProfileRow, writeApproved, writeDraft, writeLive } from "./business.repo.js";
import { mergeProfile, shorterLists } from "./business-merge.js";

declare module "../../hooks.js" {
  interface HookEvents {
    /** Business and voice changed: `live` (edit or approve) or `draft` (saved, edited, discarded). */
    "business:changed": { part: "live" | "draft"; by: string };
  }
}

/** Live and draft share one row; this keeps the row well under hosted SQLite row limits. */
const PROFILE_MAX_BYTES = 256 * 1024;

async function loadView(deps: Deps): Promise<BusinessProfileView> {
  const row = await findProfileRow(deps.db);
  // A draft the owner sent back carries the owner's note (an open AI note) until the AI saves again.
  const sentBack = row?.draft ? await findOpenNoteText(deps.db, "profile", PROFILE_DRAFT) : null;
  return {
    live: row?.live ?? EMPTY_BUSINESS_PROFILE,
    liveUpdatedAt: row?.liveUpdatedAt ?? null,
    draft: row?.draft ?? null,
    draftUpdatedAt: row?.draftUpdatedAt ?? null,
    ...(sentBack !== null && { draftSentBack: sentBack }),
  };
}

function checkSize(profile: BusinessProfile): BusinessProfile {
  if (new TextEncoder().encode(JSON.stringify(profile)).length > PROFILE_MAX_BYTES) {
    throw new AppError("payload_too_large", "The profile is too long. Shorten the documents.");
  }
  return profile;
}

/** What changed, without the text itself (audit rows never hold the owner's words). */
const summary = (p: BusinessProfile) => ({
  locales: p.texts.map((t) => t.locale),
  documents: p.documents.map((d) => d.title),
});

async function done(deps: Deps, actor: Actor, action: string, part: "live" | "draft", p: BusinessProfile) {
  await recordAudit(deps, actor, { action, targetType: "business_profile", meta: summary(p) });
  await deps.hooks.emit("business:changed", { part, by: actor.userId });
  return loadView(deps);
}

/** Everyone may read it (their AI writes in this voice); visitors never see it. */
export async function getBusinessProfile(deps: Deps, actor: Actor): Promise<BusinessProfileView> {
  requirePermission(actor, "business:read");
  return loadView(deps);
}

/** A person edits the live profile by hand (people only, like settings). The draft stays. */
export async function updateBusinessProfile(deps: Deps, actor: Actor, input: unknown) {
  requireHumanPermission(actor, "settings:manage");
  const profile = checkSize(BusinessProfileSchema.parse(input));
  await writeLive(deps.db, profile, deps.clock.now(), actor.userId);
  return done(deps, actor, "business.update", "live", profile);
}

/** No document, and no language with a field besides `locale`. */
const isEmptyPart = (part: BusinessProfile) =>
  part.documents.length === 0 &&
  part.texts.every((text) => Object.entries(text).every(([key, v]) => key === "locale" || v === undefined));

/** Removing every item of a list is a person's edit: an AI sending `goals: []` must not wipe it. */
function refuseEmptiedList(base: BusinessProfile, part: BusinessProfile) {
  const shorter = shorterLists(base, part);
  const emptied = shorter.find((list) => list.to === 0);
  if (emptied) {
    throw new AppError(
      "validation",
      `Not saved: ${emptied.path} is an empty list and would remove all ${emptied.from} items. Leave the list out to keep it, or send the items to keep. Only the owner empties a list, in the admin panel.`,
    );
  }
  return shorter;
}

/** The owner can edit the waiting draft too (ADR 0073): words the AI has not read are never replaced. */
const draftNotRead = () =>
  new AppError(
    "conflict",
    'Not saved: a draft waits, and you have not read it as it is now (the owner may have changed it by hand). Read it (get_site_info part "profileDraft"), keep the owner\'s words, then send its `draftUpdatedAt` with only the parts to change.',
  );
const draftGone = () =>
  new AppError(
    "conflict",
    'Not saved: the draft you read no longer waits (the owner approved or discarded it). Read the profile in use (get_site_info part "profile"), then send only the parts to change, without `draftUpdatedAt`.',
  );

/**
 * The AI's only write: lays `input` (all or part of a profile) over the current draft, or over
 * the live profile when there is none, and saves the result as the one draft. Live never changes.
 * `seen`: the `draftUpdatedAt` of the waiting draft the AI read, null when it knows of none.
 */
export async function saveBusinessDraft(
  deps: Deps,
  actor: Actor,
  input: unknown,
  seen: string | null = null,
) {
  requirePermission(actor, "business:edit_draft");
  const part = BusinessAiDraftSchema.parse(input);
  if (isEmptyPart(part)) {
    throw new AppError("validation", "Nothing to save: send at least one text field, list or document.");
  }
  const view = await loadView(deps);
  if (view.draftUpdatedAt !== seen) throw view.draft ? draftNotRead() : draftGone();
  const base = view.draft ?? view.live;
  const shorter = refuseEmptiedList(base, part);
  const merged = BusinessProfileSchema.safeParse(mergeProfile(base, part));
  if (!merged.success) {
    // For example a 21st document after the merge: say what is wrong, so the AI can tell the owner.
    const issue = merged.error.issues[0];
    throw new AppError("validation", `Not saved: ${issue?.path.join(".") || "profile"}: ${issue?.message}`);
  }
  const next = checkSize(merged.data);
  if (!(await writeDraft(deps.db, seen, next, deps.clock.now(), actor.userId))) throw draftNotRead();
  await closeNotesFor(deps, actor, "profile", [PROFILE_DRAFT]);
  return { ...(await done(deps, actor, "business.draft_save", "draft", part)), shorter };
}

const draftChanged = () => new AppError("conflict", "Your AI changed the draft. Check it again.");

/** The draft the person saw and its version, or a conflict: the AI may have saved a newer one since. */
async function seenDraft(deps: Deps, input: unknown): Promise<{ draft: BusinessProfile; seen: string }> {
  const { draftUpdatedAt } = BusinessDraftActionSchema.parse({
    draftUpdatedAt: (input as { draftUpdatedAt?: unknown } | null)?.draftUpdatedAt,
  });
  const view = await loadView(deps);
  if (!view.draft) throw new AppError("conflict", "There is no draft waiting");
  if (view.draftUpdatedAt !== draftUpdatedAt) throw draftChanged();
  return { draft: view.draft, seen: draftUpdatedAt };
}

/** "Edit first": a person changes part of the draft they saw, then approves it. */
export async function editBusinessDraft(deps: Deps, actor: Actor, input: unknown) {
  requireHumanPermission(actor, "settings:manage");
  const { part } = BusinessDraftEditSchema.parse(input);
  const { draft, seen } = await seenDraft(deps, input);
  const next = checkSize(BusinessProfileSchema.parse(mergeProfile(draft, part)));
  if (!(await writeDraft(deps.db, seen, next, deps.clock.now(), actor.userId))) throw draftChanged();
  // A sent-back draft the owner then fixed by hand waits for the owner again.
  await closeNotesFor(deps, actor, "profile", [PROFILE_DRAFT]);
  return done(deps, actor, "business.draft_edit", "draft", part);
}

/** Approve: the draft becomes the live profile. People only. */
export async function approveBusinessDraft(deps: Deps, actor: Actor, input: unknown) {
  requireHumanPermission(actor, "settings:manage");
  const { draft, seen } = await seenDraft(deps, input);
  if (!(await writeApproved(deps.db, seen, draft, deps.clock.now(), actor.userId))) throw draftChanged();
  await closeNotesFor(deps, actor, "profile", [PROFILE_DRAFT]);
  return done(deps, actor, "business.approve", "live", draft);
}

export async function discardBusinessDraft(deps: Deps, actor: Actor, input: unknown) {
  requireHumanPermission(actor, "settings:manage");
  const { draft, seen } = await seenDraft(deps, input);
  if (!(await clearDraft(deps.db, seen))) throw draftChanged();
  await closeNotesFor(deps, actor, "profile", [PROFILE_DRAFT]);
  return done(deps, actor, "business.discard", "draft", draft);
}

/**
 * Send the draft back with a note. Nothing goes live and the draft is kept; it stops waiting for
 * the owner until the AI saves it again (the note then closes by itself). People only.
 */
export async function sendBackBusinessDraft(deps: Deps, actor: Actor, input: unknown) {
  requireHumanPermission(actor, "settings:manage");
  const { note } = BusinessDraftSendBackSchema.parse(input);
  const { draft } = await seenDraft(deps, input);
  await closeNotesFor(deps, actor, "profile", [PROFILE_DRAFT]);
  await noteSentBack(deps, actor, { type: "profile", id: PROFILE_DRAFT }, note);
  return done(deps, actor, "business.draft_send_back", "draft", draft);
}
