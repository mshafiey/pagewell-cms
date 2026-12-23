import { localeOfText, normalizeText } from "@pagewell/i18n";
import type {
  CreatePageInput,
  Page,
  PageBlockChange,
  PageListQuery,
  PostCounts,
  PostTransitionInput,
  UpdatePageInput,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertMayAddContent } from "../content-guard.js";
import { assertMediaExist, pageMediaRefs } from "../media/media.refs.js";
import { canTransition, needsPublishRight } from "../posts/posts.rules.js";
import { endPreviewLinks } from "../preview-links/preview-links.end.js";
import { nextReviewNote, syncNotes } from "../review-note.js";
import { assertBaseRevision, LOOK_AGAIN, readAgain } from "../revision-check.js";
import { emitSiteChanged, emitTransition } from "../site-changed.js";
import { assertSlugsFree } from "../slugs.js";
import { applyBlockChanges } from "./pages.changes.js";
import { prepareTranslations } from "./pages.prepare.js";
import { countPageTabs, insertPage, listPageIds, loadPages, setHome, updateWorkflow } from "./pages.repo.js";
import {
  changedMeanwhile,
  getEditable,
  getLive,
  guardWrite,
  requireDraftOrPublisher,
  saveContent,
} from "./pages.save.js";

export type PagePage = { items: Page[]; nextCursor: string | null };

export async function listPages(deps: Deps, actor: Actor, query: PageListQuery): Promise<PagePage> {
  requirePermission(actor, "pages:read");
  const q = query.q && normalizeText(query.q, query.locale ?? localeOfText(query.q));
  const rows = await listPageIds(deps.db, query, q, query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const items = await loadPages(
    deps.db,
    page.map((r) => r.id),
  );
  return { items, nextCursor: rows.length > query.limit && last ? `${last.updatedAt}|${last.id}` : null };
}

export async function countPages(deps: Deps, actor: Actor): Promise<PostCounts> {
  requirePermission(actor, "pages:read");
  return countPageTabs(deps.db);
}

export async function getPage(deps: Deps, actor: Actor, id: string): Promise<Page> {
  requirePermission(actor, "pages:read");
  return getLive(deps, id);
}

/**
 * `publish` is for the first pages of a site only (people with publish rights): the page goes live in the same write.
 * `home`: as the home page of a site that has none.
 */
export async function createPage(
  deps: Deps,
  actor: Actor,
  input: CreatePageInput,
  opts: { publish?: boolean; home?: boolean } = {},
): Promise<Page> {
  requirePermission(actor, "pages:create");
  if (opts.publish) requirePermission(actor, "pages:publish");
  await assertMayAddContent(deps);
  const now = deps.clock.now();
  const translations = prepareTranslations(input.translations, actor.type === "ai");
  const page: Page = {
    id: deps.ids.newId(),
    status: opts.publish ? "published" : "draft",
    authorId: actor.userId,
    isHome: opts.publish === true && opts.home === true,
    publishAt: null,
    publishedAt: opts.publish ? now : null,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    translations,
  };
  await assertSlugsFree(deps.db, page.translations);
  await assertMediaExist(deps.db, actor, pageMediaRefs(page.translations));
  await deps.hooks.emit("content:beforeSave", { type: "page", id: page.id, by: actor.userId });
  await guardWrite(() => insertPage(deps.db, page));
  await recordAudit(deps, actor, {
    action: "page.create",
    targetType: "page",
    targetId: page.id,
    ...(opts.publish ? { meta: { published: true } } : {}),
  });
  if (opts.publish) await emitTransition(deps, actor, { type: "page", id: page.id }, "draft", "published");
  return page;
}

/** `baseRevision`: the `updatedAt` the caller read (the AI); changed since → conflict. */
export function updatePage(
  deps: Deps,
  actor: Actor,
  id: string,
  input: UpdatePageInput,
  baseRevision?: string,
) {
  return editPage(deps, actor, id, baseRevision, () => input);
}

/** Add, move, update or remove single blocks by id; one save, all or nothing. */
export function changePageBlocks(
  deps: Deps,
  actor: Actor,
  id: string,
  changes: PageBlockChange[],
  baseRevision?: string,
) {
  return editPage(deps, actor, id, baseRevision, (page) => ({
    translations: applyBlockChanges(page.translations, changes),
  }));
}

async function editPage(
  deps: Deps,
  actor: Actor,
  id: string,
  baseRevision: string | undefined,
  make: (page: Page) => UpdatePageInput,
) {
  const page = await getEditable(deps, actor, id);
  requireDraftOrPublisher(actor, page);
  assertBaseRevision(page.updatedAt, baseRevision, readAgain("page"));
  return saveContent(deps, actor, page, make(page), "page.update");
}

export async function transitionPage(deps: Deps, actor: Actor, id: string, input: PostTransitionInput) {
  const page = await getEditable(deps, actor, id);
  const { to } = input;
  if (!canTransition(page.status, to)) {
    throw new AppError("conflict", `A page cannot go from ${page.status} to ${to}`);
  }
  if (needsPublishRight(page.status, to)) requirePermission(actor, "pages:publish");
  assertBaseRevision(page.updatedAt, input.baseRevision, LOOK_AGAIN);
  if (page.isHome && to !== "published") {
    throw new AppError("conflict", "Choose another home page before unpublishing this one");
  }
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
    publishedAt: to === "published" ? (page.publishedAt ?? now) : page.publishedAt,
    updatedAt: now,
    reviewNote: nextReviewNote(actor, page.status, to, input.note, now, input.makeHome),
  };
  if (!(await updateWorkflow(deps.db, page, next))) throw changedMeanwhile();
  await syncNotes(deps, actor, { type: "page", id }, to, next.reviewNote);
  await recordAudit(deps, actor, {
    action: "page.transition",
    targetType: "page",
    targetId: id,
    meta: { from: page.status, to, ...(next.reviewNote && { note: true }) },
  });
  await endPreviewLinks(deps, { type: "page", id }, to);
  await emitTransition(deps, actor, { type: "page", id }, page.status, to);
  return { ...page, ...next };
}

/** Makes a published page the home page ("/"). Changes the live site, so it needs publish rights. */
export async function setHomePage(deps: Deps, actor: Actor, id: string): Promise<void> {
  requirePermission(actor, "pages:publish");
  const page = await getLive(deps, id);
  if (page.isHome) return;
  if (page.status !== "published" || page.trashedAt) {
    throw new AppError("conflict", "Only a published page can be the home page");
  }
  if (!(await setHome(deps.db, id, deps.clock.now()))) throw changedMeanwhile();
  await recordAudit(deps, actor, { action: "page.set_home", targetType: "page", targetId: id });
  await emitSiteChanged(deps, "content", actor);
}
