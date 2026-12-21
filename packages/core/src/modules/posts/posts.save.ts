import type { Post, UpdatePostInput } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertMediaExist, newRefs, postMediaRefs } from "../media/media.refs.js";
import { emitLive, emitSiteChanged } from "../site-changed.js";
import { assertSlugsFree } from "../slugs.js";
import { missingRefs } from "./posts.refs.js";
import { replacePostContent } from "./posts.repo.js";
import { nextPostContent } from "./posts.rules.js";
import { revisionStatements } from "./revisions.repo.js";

// The content save shared by every post edit (update, restore a revision).

export const changedMeanwhile = () =>
  new AppError("conflict", "This post was changed meanwhile, reload and retry");

// A race on the unique slug index, or a category/tag/cover deleted meanwhile, surfaces as a database error.
export async function guardWrite(db: Deps["db"], post: Post, write: () => Promise<void>) {
  try {
    await write();
  } catch (err) {
    const text = `${err} ${(err as { cause?: unknown }).cause ?? ""}`;
    if (text.includes("UNIQUE")) throw new AppError("conflict", "Another post already uses this slug");
    if (text.includes("FOREIGN KEY")) {
      const fields = await missingRefs(db, post);
      const message = Object.values(fields).flat().join("; ");
      throw new AppError(
        "validation",
        message || "The category, a tag or the cover image does not exist",
        fields,
      );
    }
    throw err;
  }
}

/** Saves new content over `before`, keeping `before` as a revision. */
export async function saveContent(
  deps: Deps,
  actor: Actor,
  before: Post,
  input: UpdatePostInput,
  action: string,
) {
  const after: Post = {
    ...before,
    ...nextPostContent(actor, before, input),
    updatedAt: deps.clock.now(),
  };
  await assertSlugsFree(deps.db, after.translations, { type: "post", id: before.id }, before.translations);
  const photos = newRefs(postMediaRefs(after.translations), postMediaRefs(before.translations));
  await assertMediaExist(deps.db, actor, photos);
  await deps.hooks.emit("content:beforeSave", { type: "post", id: before.id, by: actor.userId });
  const revision = {
    id: deps.ids.newId(),
    authorId: actor.userId,
    viaAi: actor.type === "ai",
    createdAt: after.updatedAt,
  };
  const snapshot = revisionStatements(deps.db, "post", before, revision);
  await guardWrite(deps.db, after, async () => {
    if (!(await replacePostContent(deps.db, after, before, snapshot))) throw changedMeanwhile();
  });
  await recordAudit(deps, actor, { action, targetType: "post", targetId: before.id });
  await deps.hooks.emit("content:afterChange", { type: "post", id: before.id, by: actor.userId });
  if (before.status === "published") {
    await emitSiteChanged(deps, "content", actor);
    await emitLive(deps, { type: "post", ids: [before.id], change: "updated", by: actor.userId });
  }
  return after;
}
