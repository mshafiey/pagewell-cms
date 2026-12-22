import type { ApprovalItem, ApprovalList, Page, PendingReview, Post, ReviewChanges } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { can, requirePermission } from "../../permissions/permissions.js";
import { getBusinessProfile } from "../business/business.service.js";
import { loadPages } from "../pages/pages.repo.js";
import { getPage, listPages } from "../pages/pages.service.js";
import { loadPosts } from "../posts/posts.repo.js";
import { getPost, listPosts } from "../posts/posts.service.js";
import { findLastLiveSnapshot } from "../posts/revisions.repo.js";
import {
  approveFirst,
  hiddenFromVisitors,
  type NotLiveLink,
  notLiveLinks,
} from "../proposals/proposals.menu-warnings.js";
import type { ListedProposal } from "../proposals/proposals.old.js";
import { listOpenProposals, listWaitingProposals, proposalTitle } from "../proposals/proposals.service.js";
import { listPendingIds } from "./pending.repo.js";
import { pageChanges, postChanges, postOtherChanges } from "./review-changes.js";

/**
 * Waiting posts and pages shown per kind (whole rows are loaded, so the same size as a normal list page keeps the
 * CPU cost known); with more waiting the list says "more".
 */
export const APPROVALS_MAX = 20;

/** When a waiting item was changed after it was sent for review; `undefined` = as it was sent. */
export function changedAfterSubmit(entry: Post | Page): string | undefined {
  const note = entry.reviewNote;
  const changed = entry.status === "in_review" && note?.kind === "submitted" && entry.updatedAt > note.at;
  return changed ? entry.updatedAt : undefined;
}

const item = (type: "post" | "page", entry: Post | Page): ApprovalItem => {
  const note = entry.reviewNote?.kind === "submitted" ? entry.reviewNote : null;
  return {
    type,
    id: entry.id,
    title: entry.translations[0]?.title ?? "",
    note: note?.text ?? null,
    at: note?.at ?? entry.updatedAt,
    updatedAt: entry.updatedAt,
    ...(type === "page" && note?.makeHome && { makeHome: true }),
    ...(note?.byAi && { byAi: true }),
  };
};

/**
 * Everything that waits for this person in one list, newest first: posts and pages in review and the
 * Business and voice draft. Each kind is listed only for someone who may approve it; nobody else gets a list.
 */
export async function listApprovals(deps: Deps, actor: Actor): Promise<ApprovalList> {
  const posts = can(actor, "posts:publish");
  const pages = can(actor, "pages:publish");
  const profile = actor.type !== "ai" && can(actor, "settings:manage");
  const proposals = await listWaitingProposals(deps, actor);
  if (!posts && !pages && !profile && !can(actor, "taxonomy:create")) {
    throw new AppError("forbidden", "You do not have permission to do this");
  }
  const waiting = { status: "in_review", limit: APPROVALS_MAX, trashed: "false", ai: "false" } as const;
  const [postPage, pagePage, view] = await Promise.all([
    posts ? listPosts(deps, actor, waiting) : null,
    pages ? listPages(deps, actor, waiting) : null,
    profile ? getBusinessProfile(deps, actor) : null,
  ]);
  const items = [
    ...(postPage?.items ?? []).map((p) => item("post", p)),
    ...(pagePage?.items ?? []).map((p) => item("page", p)),
  ];
  // A profile draft that was sent back waits for the AI, not for the owner.
  if (view?.draft && view.draftUpdatedAt && view.draftSentBack === undefined) {
    items.push({
      type: "profile",
      id: null,
      title: "Business and voice",
      note: null,
      at: view.draftUpdatedAt,
      byAi: true,
    });
  }
  // What the AI suggests (a category, a tag). The list shows each as a card with its own buttons.
  // The mark only helps: a failed read never breaks the list.
  const notLive = await notLiveLinks(deps, proposals, hiddenFromVisitors).catch(
    () => new Map<string, NotLiveLink[]>(),
  );
  for (const proposal of proposals) {
    const hidden = notLive.get(proposal.id)?.map((l) => l.id);
    items.push({
      type: "proposal",
      id: proposal.id,
      title: proposalTitle(proposal),
      note: proposal.note,
      at: proposal.updatedAt,
      byAi: true,
      proposal,
      ...(proposal.old && { old: true }),
      ...(hidden && { notLive: hidden }),
    });
  }
  items.sort((a, b) => b.at.localeCompare(a.at));
  return { items, more: Boolean(postPage?.nextCursor || pagePage?.nextCursor) };
}

/**
 * What one waiting post or page changes, for the review view. A post or page that was never published is
 * new; else it is compared with the last live content the revisions kept.
 */
export async function getReviewChanges(
  deps: Deps,
  actor: Actor,
  type: "post" | "page",
  id: string,
): Promise<ReviewChanges> {
  // Like the inbox: only someone who may approve it. It shows the text of an old revision, which the
  // revision list (read rights) does not.
  requirePermission(actor, type === "post" ? "posts:publish" : "pages:publish");
  const entry = type === "post" ? await getPost(deps, actor, id) : await getPage(deps, actor, id);
  const snapshot = entry.publishedAt ? await findLastLiveSnapshot(deps.db, type, id) : undefined;
  const before = (snapshot ?? null) as (Post & Page) | null;
  const changedAt = changedAfterSubmit(entry);
  const languages = type === "post" ? postChanges(before, entry as Post) : pageChanges(before, entry as Page);
  return {
    type,
    id,
    status: entry.status,
    title: entry.translations[0]?.title ?? "",
    isNew: !before,
    languages,
    other: type === "post" ? postOtherChanges(before, entry as Post) : [],
    updatedAt: entry.updatedAt,
    ...(changedAt && { changedAt }),
  };
}

/** One proposal as the AI's pending list shows it. */
function pendingProposal(p: ListedProposal, notLive: Map<string, NotLiveLink[]>): PendingReview {
  const waiting = p.state === "waiting";
  const needsFirst = waiting ? notLive.get(p.id) : undefined;
  return {
    type: "proposal",
    kind: p.kind,
    id: p.id,
    title: proposalTitle(p),
    ...("menuId" in p.data && { menuId: p.data.menuId, locale: p.data.locale }),
    ...(p.old && waiting && { old: true }),
    ...(needsFirst && { needsFirst }),
    status: waiting ? "waiting" : "sent_back",
    note: waiting ? p.note : p.reply,
    submitNote: waiting ? p.note : null,
    reason: waiting ? null : p.reply,
    changedAfterSubmit: false,
    updatedAt: p.updatedAt,
  };
}

/**
 * For the AI (and its person): everything that waits for review and everything that was sent back with a
 * reason, newest first. A sent-back item stays here until it is sent for review again. Read rights apply.
 */
export async function listPendingReviews(deps: Deps, actor: Actor): Promise<PendingReview[]> {
  const ids = await listPendingIds(deps.db, APPROVALS_MAX);
  const [postList, pageList, view, proposals] = await Promise.all([
    can(actor, "posts:read") ? loadPosts(deps.db, ids.posts) : [],
    can(actor, "pages:read") ? loadPages(deps.db, ids.pages) : [],
    can(actor, "business:read") ? getBusinessProfile(deps, actor) : null,
    can(actor, "taxonomy:read") ? listOpenProposals(deps, actor) : [],
  ]);
  const pending = (type: "post" | "page", entry: Post | Page): PendingReview => {
    const waiting = entry.status === "in_review";
    const note = entry.reviewNote?.text ?? null;
    return {
      type,
      id: entry.id,
      title: entry.translations[0]?.title ?? "",
      status: waiting ? "waiting" : "sent_back",
      note,
      submitNote: waiting ? note : null,
      reason: waiting ? null : note,
      changedAfterSubmit: changedAfterSubmit(entry) !== undefined,
      updatedAt: entry.updatedAt,
    };
  };
  const items = [...postList.map((p) => pending("post", p)), ...pageList.map((p) => pending("page", p))];
  if (view?.draft && view.draftUpdatedAt) {
    const profile = { type: "profile" as const, id: null, title: "Business and voice" };
    const reason = view.draftSentBack ?? null;
    const rest = { note: reason, submitNote: null, reason, changedAfterSubmit: false };
    const status = reason === null ? ("waiting" as const) : ("sent_back" as const);
    items.push({ ...profile, status, ...rest, updatedAt: view.draftUpdatedAt });
  }
  // What the owner approves first. The hint only helps: a failed read never breaks the list.
  // Only what the owner can approve now.
  const notLive = await notLiveLinks(deps, proposals, approveFirst).catch(
    () => new Map<string, NotLiveLink[]>(),
  );
  items.push(...proposals.map((p) => pendingProposal(p, notLive)));
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
