import type { Page, UpdatePageInput } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requireLiveRight, requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { keepUnsentLanguages } from "../keep-languages.js";
import { assertMediaExist, newRefs, pageMediaRefs } from "../media/media.refs.js";
import { revisionStatements } from "../posts/revisions.repo.js";
import { emitLive, emitSiteChanged } from "../site-changed.js";
import { assertSlugsFree } from "../slugs.js";
import { prepareTranslations } from "./pages.prepare.js";
import { findPage, replacePageContent } from "./pages.repo.js";

// The content save shared by every page edit (update, block changes, restore a revision).

const isLive = (page: Page) => page.status === "scheduled" || page.status === "published";

export async function getLive(deps: Deps, id: string): Promise<Page> {
  const page = await findPage(deps.db, id);
  if (!page) throw new AppError("not_found", "Page not found");
  return page;
}

export async function getEditable(deps: Deps, actor: Actor, id: string): Promise<Page> {
  requirePermission(actor, "pages:edit");
  const page = await getLive(deps, id);
  if (page.trashedAt) throw new AppError("conflict", "This page is in the trash, restore it first");
  return page;
}

// Live pages change only with publish rights, so the AI (drafts only) cannot rewrite them.
export function requireDraftOrPublisher(actor: Actor, page: Page) {
  if (isLive(page)) requireLiveRight(actor, "pages:publish", { kind: "page", status: page.status });
}

export const changedMeanwhile = () =>
  new AppError("conflict", "This page was changed meanwhile, reload and retry");

// A race on the unique slug index surfaces as a database error.
export async function guardWrite(write: () => Promise<void>) {
  try {
    await write();
  } catch (err) {
    if (`${err} ${(err as { cause?: unknown }).cause ?? ""}`.includes("UNIQUE")) {
      throw new AppError("conflict", "Another page or post already uses this slug");
    }
    throw err;
  }
}

/**
 * The languages of a page after an update: checked, and for the AI the languages it did not send stay.
 */
export function nextPageTranslations(
  actor: Actor,
  before: Page["translations"],
  sent: NonNullable<UpdatePageInput["translations"]>,
): Page["translations"] {
  return keepUnsentLanguages(actor, before, prepareTranslations(sent, actor.type === "ai"));
}

/** Saves new content over `before`, keeping `before` as a revision. Block order = array order. */
export async function saveContent(
  deps: Deps,
  actor: Actor,
  before: Page,
  input: UpdatePageInput,
  action: string,
) {
  const after: Page = {
    ...before,
    translations: input.translations
      ? nextPageTranslations(actor, before.translations, input.translations)
      : before.translations,
    updatedAt: deps.clock.now(),
  };
  await assertSlugsFree(deps.db, after.translations, { type: "page", id: before.id }, before.translations);
  const photos = newRefs(pageMediaRefs(after.translations), pageMediaRefs(before.translations));
  await assertMediaExist(deps.db, actor, photos);
  await deps.hooks.emit("content:beforeSave", { type: "page", id: before.id, by: actor.userId });
  const revision = {
    id: deps.ids.newId(),
    authorId: actor.userId,
    viaAi: actor.type === "ai",
    createdAt: after.updatedAt,
  };
  const snapshot = revisionStatements(deps.db, "page", before, revision);
  await guardWrite(async () => {
    if (!(await replacePageContent(deps.db, after, before, snapshot))) throw changedMeanwhile();
  });
  await recordAudit(deps, actor, { action, targetType: "page", targetId: before.id });
  await deps.hooks.emit("content:afterChange", { type: "page", id: before.id, by: actor.userId });
  if (before.status === "published") {
    await emitSiteChanged(deps, "content", actor);
    await emitLive(deps, { type: "page", ids: [before.id], change: "updated", by: actor.userId });
  }
  return after;
}
