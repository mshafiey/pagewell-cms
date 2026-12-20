import {
  isChangeKind,
  PageChangeDataSchema,
  PostChangeDataSchema,
  type Proposal,
  type ReviewChanges,
  type UpdatePostInput,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { can, requirePermission } from "../../permissions/permissions.js";
import { pageChanges, postChanges, postOtherChanges } from "../approvals/review-changes.js";
import { assertMediaExist, newRefs, postMediaRefs } from "../media/media.refs.js";
import { getPage } from "../pages/pages.service.js";
import { nextPostContent } from "../posts/posts.rules.js";
import { canEditPost, getPost } from "../posts/posts.service.js";
import { assertBaseRevision } from "../revision-check.js";
import { requireHumanPermission } from "../site-changed.js";
import { assertSlugsFree } from "../slugs.js";
import { oldOnes } from "./proposals.old.js";
import { findProposal } from "./proposals.repo.js";
import { type Ask, RIGHT, saveProposal } from "./proposals.service.js";

// A changed version of a live post or page is a proposal row with the whole new
// version. The live item stays as it is until a person approves; the public site never reads proposals.

const notLive = (kind: "post" | "page") => `This ${kind} is not live. Change it with update_draft_${kind}.`;
const isLive = (item: { status: string; trashedAt: string | null }) =>
  (item.status === "published" || item.status === "scheduled") && !item.trashedAt;

/**
 * The AI sends a change to a published or scheduled post, merged like an update and checked like
 * one. Nothing is written to the post. `baseRevision`: the `updatedAt` the AI read.
 */
export async function proposePostChange(
  deps: Deps,
  actor: Actor,
  input: Ask & { id: string; change: UpdatePostInput; baseRevision?: string },
): Promise<Proposal> {
  requirePermission(actor, "posts:create");
  const post = await getPost(deps, actor, input.id);
  if (!canEditPost(actor, post)) throw new AppError("forbidden", "You do not have permission to do this");
  if (!isLive(post)) throw new AppError("conflict", notLive("post"));
  assertBaseRevision("post", post.updatedAt, input.baseRevision);
  const next = nextPostContent(actor, post, input.change);
  await assertSlugsFree(deps.db, next.translations, { type: "post", id: post.id }, post.translations);
  const photos = newRefs(postMediaRefs(next.translations), postMediaRefs(post.translations));
  await assertMediaExist(deps.db, actor, photos);
  const title = next.translations[0]?.title ?? "";
  const data = PostChangeDataSchema.parse({ targetId: post.id, base: post.updatedAt, title, input: next });
  return saveProposal(deps, actor, "post_change", data, input);
}

/** A waiting change, for a person who may approve it. The same answer for "no such change" and "not a change". */
async function waitingChange(deps: Deps, actor: Actor, id: string) {
  // Before the lookup, so an id tells nothing to someone who approves neither.
  if (actor.type === "ai" || !(can(actor, "posts:publish") || can(actor, "pages:publish"))) {
    throw new AppError("forbidden", "You do not have permission to do this");
  }
  const proposal = await findProposal(deps.db, id);
  if (!proposal || !isChangeKind(proposal.kind) || proposal.state !== "waiting") {
    throw new AppError("not_found", "No waiting change with this id");
  }
  requireHumanPermission(actor, RIGHT[proposal.kind]);
  return proposal;
}

/**
 * For the review screen: what a waiting change changes against the live post or page, as the lines of 19.5.
 * `updatedAt` is the proposal's: Approve sends it back, so a proposal changed meanwhile is not approved unseen.
 */
export async function getProposalChanges(deps: Deps, actor: Actor, id: string): Promise<ReviewChanges> {
  const proposal = await waitingChange(deps, actor, id);
  const old = (await oldOnes(deps, actor, [proposal])).size > 0;
  const answer = (type: "post" | "page", live: { id: string; status: string }, title: string) => ({
    type,
    id: live.id,
    status: live.status,
    title,
    isNew: false,
    updatedAt: proposal.updatedAt,
    ...(old && { old }),
  });
  if (proposal.kind === "post_change") {
    const data = PostChangeDataSchema.parse(proposal.data);
    const live = await getPost(deps, actor, data.targetId);
    const after = { ...live, ...data.input };
    const lines = { languages: postChanges(live, after), other: postOtherChanges(live, after) };
    return { ...answer("post", live, data.title), ...lines };
  }
  const data = PageChangeDataSchema.parse(proposal.data);
  const live = await getPage(deps, actor, data.targetId);
  const after = { ...live, ...data.input };
  return { ...answer("page", live, data.title), languages: pageChanges(live, after), other: [] };
}

/** The proposed version of a page, for the preview on the review screen. Nothing is written. */
export async function getProposedPage(deps: Deps, actor: Actor, id: string) {
  const proposal = await waitingChange(deps, actor, id);
  const data = proposal.kind === "page_change" ? PageChangeDataSchema.parse(proposal.data) : undefined;
  if (!data?.input) throw new AppError("not_found", "No waiting page change with this id");
  return { pageId: data.targetId, translations: data.input.translations };
}
