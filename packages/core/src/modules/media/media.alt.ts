import type { Media } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { aiCreatedIds, insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { replaceAlt } from "./media.repo.js";
import { getMedia, normalizeAlt } from "./media.service.js";
import { isMediaLive } from "./media.usage.js";

const ASK_THE_OWNER = "ask the owner to change it in the admin panel (Photos)";

/**
 * Why an account without `media:edit` (the AI) may not change this photo's alt texts; null = it may.
 * Only its own AI upload that nothing live shows: a text on the live site changes only by a person (ADR 0007).
 */
async function altRefusal(deps: Deps, actor: Actor, media: Media): Promise<string | null> {
  const aiMade = (await aiCreatedIds(deps.db, "media", [media.id])).has(media.id);
  if (media.uploadedBy !== actor.userId || !aiMade) {
    return `You did not upload this photo, so you cannot change its alt text: ${ASK_THE_OWNER}`;
  }
  if (await isMediaLive(deps.db, media.id)) {
    return `This photo is on the live site, so you cannot change its alt text: ${ASK_THE_OWNER}`;
  }
  return null;
}

/** The alt texts of an own upload that is not live yet. `refused` = the reason, nothing was changed. */
export async function tryFixOwnAlt(
  deps: Deps,
  actor: Actor,
  media: Media,
  alt: Media["alt"],
): Promise<{ media: Media; refused?: string }> {
  requirePermission(actor, "media:create");
  const refused = await altRefusal(deps, actor, media);
  if (refused) return { media, refused };
  const next = { ...media, alt: normalizeAlt(alt) };
  await replaceAlt(deps.db, next);
  const row = auditRow(deps, actor, { action: "media.update", targetType: "media", targetId: media.id });
  await insertAuditRow(deps.db, row);
  return { media: next };
}

/** `update_media_alt`: the same, by id; a refusal is an error the AI reads. */
export async function fixOwnMediaAlt(
  deps: Deps,
  actor: Actor,
  id: string,
  alt: Media["alt"],
): Promise<Media> {
  const fixed = await tryFixOwnAlt(deps, actor, await getMedia(deps, actor, id), alt);
  if (fixed.refused) throw new AppError("forbidden", fixed.refused);
  return fixed.media;
}
