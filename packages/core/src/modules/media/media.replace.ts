import { type CreateMediaInput, MEDIA_MAX_PIXELS, type Media } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { emitSiteChanged, requireHumanPermission } from "../site-changed.js";
import { makeCopies } from "./media.copies.js";
import { replaceMediaRow } from "./media.repo.js";
import { allKeys, httpMetadataFor, mediaKey } from "./media.rules.js";
import { checkFile, checkQuota, getMedia } from "./media.service.js";
import { readPixelSize } from "./media.size.js";
import { stripMetadata } from "./media.strip.js";

const isPdf = (mimeType: string) => mimeType === "application/pdf";

/**
 * "Upload a new version": a new file takes the place of this one everywhere it is used, because posts
 * and pages point at the id. Same kind of file (a photo for a photo, a PDF for a PDF). The file gets a new
 * address (files are cached for a year, so an address never changes its bytes); the name and the texts stay;
 * the smaller sizes are sent again by the browser, as after an upload. People only: it changes the live site.
 */
export async function replaceMediaFile(
  deps: Deps,
  actor: Actor,
  id: string,
  input: CreateMediaInput,
  sent: ArrayBuffer,
): Promise<Media> {
  requireHumanPermission(actor, "media:edit");
  const old = await getMedia(deps, actor, id);
  if (isPdf(old.mimeType) !== isPdf(input.mimeType)) {
    const message = isPdf(old.mimeType)
      ? "Upload a PDF: this file is a PDF"
      : "Upload a photo: this file is a photo";
    throw new AppError("validation", message, { mimeType: [message] });
  }
  checkFile(sent, input.mimeType, input.size);
  // Hidden photo data is removed, as on upload (ADR 0040); `size` is the stored size.
  const body = stripMetadata(sent, input.mimeType);
  await checkQuota(deps, actor, body.byteLength);
  const real = readPixelSize(body, input.mimeType);
  if (real && Math.max(real.width, real.height) > MEDIA_MAX_PIXELS) {
    throw new AppError("validation", "Image is too large in pixels", {
      file: ["Image is too large in pixels"],
    });
  }
  const now = deps.clock.now();
  const next: Media = {
    ...old,
    key: mediaKey(deps.ids.newId(), input.mimeType, now),
    mimeType: input.mimeType,
    size: body.byteLength,
    width: real?.width ?? input.width ?? null,
    height: real?.height ?? input.height ?? null,
    variants: [],
    // The person who sent this file may add its smaller sizes, for a short time (`addMediaVariant`).
    uploadedBy: actor.userId,
    createdAt: now,
  };
  // The download name is the sent file's own name (checked against its type), never the display name a
  // person typed: that one has no extension rule.
  await deps.storage.put(next.key, body, httpMetadataFor(next.mimeType, input.filename));
  const { alt: _alt, ...row } = next;
  if (!(await replaceMediaRow(deps.db, row))) {
    await deps.storage.delete([next.key]);
    throw new AppError("not_found", "Media not found");
  }
  const meta = { mimeType: next.mimeType, size: next.size };
  await recordAudit(deps, actor, { action: "media.replace", targetType: "media", targetId: id, meta });
  await emitSiteChanged(deps, "media", actor);
  // Last, and never fatal: the new version is live already; a leftover old file harms nobody.
  try {
    await deps.storage.delete(allKeys(old));
  } catch {
    deps.log.warn("media.replace: old files not deleted", { id });
  }
  return makeCopies(deps, next, body);
}
