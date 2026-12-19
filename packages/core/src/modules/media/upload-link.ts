import { MEDIA_MAX_BYTES, type Media } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { readBlob, signBlob } from "../auth/signed-blob.js";
import { aiActorOfGrant } from "../oauth/oauth-tokens.service.js";
import { findMedia } from "./media.repo.js";
import { uploadMedia } from "./media.service.js";
import { PHOTO_TYPES, photoInput } from "./upload-url.js";

// A photo too big for the chat. The owner's AI asks for a one-time link; the owner opens it and drops the
// file; the AI asks again with the same id and gets the photo. The signed link is the key (30 minutes, one
// file). The file is stored as the AI's upload, checked like any other, under the grant that asked: a
// revoked connection cannot use its link any more.

const PURPOSE = "upload-link";
export const UPLOAD_LINK_MS = 30 * 60 * 1000;
/** One use: the key holds "<photo id> <grant id>" once a file came in, kept a day so the AI can ask for it. */
const usedKey = (id: string) => `upload-link:${id}`;
const USED_TTL_S = 24 * 60 * 60;
const BUSY = "busy";

type Claims = { i: string; g: string; exp: string };

/** A new link for the AI's grant. Only a connected AI app asks for one; people upload in the admin. */
export async function newUploadLink(deps: Deps, actor: Actor) {
  requirePermission(actor, "media:create");
  if (actor.type !== "ai" || !actor.grantId) {
    throw new AppError("forbidden", "Only a connected AI app asks for an upload link");
  }
  const id = deps.ids.newId();
  const exp = new Date(Date.parse(deps.clock.now()) + UPLOAD_LINK_MS).toISOString();
  const claims: Claims = { i: id, g: actor.grantId, exp };
  return { uploadId: id, token: await signBlob(deps.config.authSecret, PURPOSE, claims), expiresAt: exp };
}

/** The link's claims while it may still be used; null when it is not ours, ran out, or a file came already. */
export async function openUploadLink(deps: Deps, token: string): Promise<Claims | null> {
  const claims = await readBlob<Claims>(deps.config.authSecret, PURPOSE, token);
  if (!claims || Date.parse(claims.exp) <= Date.parse(deps.clock.now())) return null;
  return (await deps.kv.get(usedKey(claims.i))) ? null : claims;
}

/** The checked create input of a dropped file; refused when it is not a photo or too big. */
function droppedPhoto(file: { bytes: ArrayBuffer; mimeType: string }) {
  const type = PHOTO_TYPES[file.mimeType];
  if (!type || !file.bytes.byteLength)
    throw new AppError("validation", "Only a photo: JPEG, PNG, WebP or AVIF.");
  if (file.bytes.byteLength > MEDIA_MAX_BYTES[type.mime]) {
    throw new AppError("payload_too_large", "The photo is too big.");
  }
  return photoInput(file.bytes, type.mime, type.ext);
}

/** The dropped file becomes a photo of the AI that asked. Refused when the link is used, old, or the grant is gone. */
export async function useUploadLink(
  deps: Deps,
  token: string,
  file: { bytes: ArrayBuffer; mimeType: string },
): Promise<Media> {
  const claims = await openUploadLink(deps, token);
  if (!claims)
    throw new AppError("not_found", "This link has been used or is too old. Ask your AI for a new one.");
  const actor = await aiActorOfGrant(deps, claims.g);
  if (!actor) throw new AppError("forbidden", "The AI app that asked is not connected any more.");
  const input = droppedPhoto(file);
  // Marked before the upload, so a later drop finds the link used. Not atomic (a key-value store): two drops
  // in the same moment may both store a photo, within the uploader's quota; accepted for a link only the owner has.
  await deps.kv.put(usedKey(claims.i), BUSY, { expirationTtl: USED_TTL_S });
  try {
    const media = await uploadMedia(deps, actor, input, file.bytes);
    await deps.kv.put(usedKey(claims.i), `${media.id} ${claims.g}`, { expirationTtl: USED_TTL_S });
    return media;
  } catch (err) {
    await deps.kv.delete(usedKey(claims.i));
    throw err;
  }
}

/** What the AI sees when it asks again: the photo once the owner dropped it, else "waiting". */
export async function uploadLinkResult(deps: Deps, actor: Actor, uploadId: string) {
  requirePermission(actor, "media:read");
  // Only the connection that asked for the link gets its photo.
  const [mediaId, grantId] = (await deps.kv.get(usedKey(uploadId)))?.split(" ") ?? [];
  const mine = actor.type === "ai" && grantId !== undefined && grantId === actor.grantId;
  const media = mine && mediaId ? await findMedia(deps.db, mediaId) : undefined;
  return media ? { status: "done" as const, media } : { status: "waiting" as const };
}
