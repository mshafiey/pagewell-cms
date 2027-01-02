import { localeOfText, normalizeText } from "@pagewell/i18n";
import {
  type CreatePostInput,
  CreatePostInputSchema,
  type Post,
  type PostCounts,
  type PostListQuery,
  type PostRevision,
  type PostTransitionInput,
  type UpdatePostInput,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps, SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { can, noPermission, requireLiveRight, requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertMayAddContent } from "../content-guard.js";
import type { KeepRead } from "../items/items.kept.js";
import { assertMediaExist, postMediaRefs } from "../media/media.refs.js";
import { endPreviewLinks } from "../preview-links/preview-links.end.js";
import { nextReviewNote, syncNotes } from "../review-note.js";
import { assertBaseRevision, LOOK_AGAIN, readAgain } from "../revision-check.js";
import { emitTransition } from "../site-changed.js";
import { assertSlugsFree } from "../slugs.js";
import {
  countPostTabs,
  findPost,
  insertPost,
  listPostIds,
  loadPosts,
  trashDraft,
  untrash,
  updateWorkflow,
} from "./posts.repo.js";
import { canTransition, needsPublishRight, normalizeTranslations } from "./posts.rules.js";
import { changedMeanwhile, guardWrite, saveContent } from "./posts.save.js";
import { findRevisionSnapshot, listRevisionRows } from "./revisions.repo.js";

export type PostPage = { items: Post[]; nextCursor: string | null };

/** Any post with `posts:edit`; with only `posts:edit_own`, just the posts you wrote. */
export const canEditPost = (actor: Actor, post: Post) =>
  can(actor, "posts:edit") || (can(actor, "posts:edit_own") && post.authorId === actor.userId);

function requireEdit(actor: Actor, post: Post) {
  if (!canEditPost(actor, post)) throw noPermission();
}

async function getLive(deps: Deps, id: string): Promise<Post> {
  const post = await findPost(deps.db, id);
  if (!post) throw new AppError("not_found", "Post not found");
  return post;
}

async function getEditable(deps: Deps, actor: Actor, id: string): Promise<Post> {
  const post = await getLive(deps, id);
  requireEdit(actor, post);
  if (post.trashedAt) throw new AppError("conflict", "This post is in the trash, restore it first");
  return post;
}

// Live content changes only through publish rights: otherwise an author, or the AI (drafts only,
// ADR 0007), could rewrite a published page without the publish step.
function requireDraftOrPublisher(actor: Actor, post: Post) {
  if (post.status === "scheduled" || post.status === "published") {
    requireLiveRight(actor, "posts:publish", { kind: "post", status: post.status });
  }
}

export async function listPosts(deps: Deps, actor: Actor, query: PostListQuery): Promise<PostPage> {
  requirePermission(actor, "posts:read");
  // Titles are stored normalized, so the search text must be too.
  const q = query.q && normalizeText(query.q, query.locale ?? localeOfText(query.q));
  const rows = await listPostIds(deps.db, query, q, query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const items = await loadPosts(
    deps.db,
    page.map((r) => r.id),
  );
  return { items, nextCursor: rows.length > query.limit && last ? `${last.updatedAt}|${last.id}` : null };
}

/** Posts per list tab. `keep` may hold the part of the published posts until the site changes. */
export async function countPosts(deps: Deps, actor: Actor, keep?: KeepRead): Promise<PostCounts> {
  requirePermission(actor, "posts:read");
  return countPostTabs(deps.db, keep);
}

/** A post the actor may change now: edit right, not in the trash, and a live one only with publish rights. */
export async function getWritablePost(deps: Deps, actor: Actor, id: string): Promise<Post> {
  const post = await getEditable(deps, actor, id);
  requireDraftOrPublisher(actor, post);
  return post;
}

export async function getPost(deps: Deps, actor: Actor, id: string): Promise<Post> {
  requirePermission(actor, "posts:read");
  return getLive(deps, id);
}

export async function createPost(deps: SecretFreeDeps, actor: Actor, input: CreatePostInput): Promise<Post> {
  requirePermission(actor, "posts:create");
  await assertMayAddContent(deps);
  const now = deps.clock.now();
  const post: Post = {
    id: deps.ids.newId(),
    status: "draft",
    authorId: actor.userId,
    categoryId: input.categoryId ?? null,
    tagIds: input.tagIds ?? [],
    coverMediaId: input.coverMediaId ?? null,
    featured: input.featured ?? false,
    publishAt: null,
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    translations: normalizeTranslations(input.translations),
  };
  await assertSlugsFree(deps.db, post.translations);
  await assertMediaExist(deps.db, actor, postMediaRefs(post.translations));
  await deps.hooks.emit("content:beforeSave", { type: "post", id: post.id, by: actor.userId });
  await guardWrite(deps.db, post, () => insertPost(deps.db, post));
  await recordAudit(deps, actor, { action: "post.create", targetType: "post", targetId: post.id });
  return post;
}

/** `baseRevision` = the `updatedAt` the caller read: changed since → conflict, nothing saved. */
export async function updatePost(
  deps: Deps,
  actor: Actor,
  id: string,
  input: UpdatePostInput,
  baseRevision?: string,
) {
  const post = await getEditable(deps, actor, id);
  requireDraftOrPublisher(actor, post);
  assertBaseRevision(post.updatedAt, baseRevision, readAgain("post"));
  // Nothing sent → nothing saved: `updatedAt` stays, no revision, no audit line.
  if (Object.values(input).every((value) => value === undefined)) return post;
  return saveContent(deps, actor, post, input, "post.update");
}

export async function transitionPost(deps: Deps, actor: Actor, id: string, input: PostTransitionInput) {
  const post = await getEditable(deps, actor, id);
  const { to } = input;
  if (!canTransition(post.status, to)) {
    throw new AppError("conflict", `A post cannot go from ${post.status} to ${to}`);
  }
  // Edit rights were checked by getEditable; going live or leaving live also needs publish rights.
  if (needsPublishRight(post.status, to)) requirePermission(actor, "posts:publish");
  assertBaseRevision(post.updatedAt, input.baseRevision, LOOK_AGAIN);
  const now = deps.clock.now();
  if (to === "scheduled" && !(input.publishAt && input.publishAt > now)) {
    throw new AppError("validation", "Scheduling needs a publish time in the future", {
      publishAt: ["Must be in the future"],
    });
  }
  if (to !== "scheduled" && input.publishAt) {
    throw new AppError("validation", "A publish time only goes with scheduling", {
      publishAt: ["Only for scheduled"],
    });
  }
  const next = {
    status: to,
    publishAt: to === "scheduled" ? (input.publishAt ?? null) : null,
    // publishedAt keeps the first go-live time, also after unpublish and republish.
    publishedAt: to === "published" ? (post.publishedAt ?? now) : post.publishedAt,
    updatedAt: now,
    reviewNote: nextReviewNote(actor, post.status, to, input.note, now),
  };
  if (input.makeHome) throw new AppError("validation", "Only a page can be the home page");
  if (!(await updateWorkflow(deps.db, post, next))) throw changedMeanwhile();
  await syncNotes(deps, actor, { type: "post", id }, to, next.reviewNote);
  await recordAudit(deps, actor, {
    action: "post.transition",
    targetType: "post",
    targetId: id,
    meta: { from: post.status, to, ...(next.reviewNote && { note: true }) },
  });
  await endPreviewLinks(deps, { type: "post", id }, to);
  await emitTransition(deps, actor, { type: "post", id }, post.status, to);
  return { ...post, ...next };
}

/** Only unpublished posts go to the trash, so a live post never vanishes by one click. */
export async function trashPost(deps: Deps, actor: Actor, id: string): Promise<void> {
  requirePermission(actor, "posts:delete");
  const post = await getLive(deps, id);
  if (post.trashedAt) return;
  if (post.status === "scheduled" || post.status === "published") {
    throw new AppError("conflict", "Move the post back to draft before trashing it");
  }
  const now = deps.clock.now();
  if (!(await trashDraft(deps.db, id, now))) throw changedMeanwhile();
  await recordAudit(deps, actor, { action: "post.trash", targetType: "post", targetId: id });
}

export async function restorePost(deps: Deps, actor: Actor, id: string): Promise<void> {
  requirePermission(actor, "posts:delete");
  const post = await getLive(deps, id);
  if (!post.trashedAt) return;
  await untrash(deps.db, id, deps.clock.now());
  await recordAudit(deps, actor, { action: "post.restore", targetType: "post", targetId: id });
}

export async function listPostRevisions(deps: Deps, actor: Actor, id: string): Promise<PostRevision[]> {
  requirePermission(actor, "posts:read");
  await getLive(deps, id);
  return listRevisionRows(deps.db, "post", id);
}

/**
 * Puts an old revision back as the current content. The current content becomes a revision too.
 * `baseRevision` as in `updatePost`: a save the caller did not see is never replaced.
 */
export async function restorePostRevision(
  deps: Deps,
  actor: Actor,
  id: string,
  revisionId: string,
  baseRevision?: string,
) {
  const post = await getEditable(deps, actor, id);
  requireDraftOrPublisher(actor, post);
  assertBaseRevision(post.updatedAt, baseRevision, readAgain("post"));
  const snapshot = await findRevisionSnapshot(deps.db, "post", id, revisionId);
  if (!snapshot) throw new AppError("not_found", "Revision not found");
  const content = CreatePostInputSchema.safeParse(snapshot);
  if (!content.success) throw new AppError("internal", "Stored revision is not valid");
  return saveContent(deps, actor, post, content.data, "post.restore_revision");
}
