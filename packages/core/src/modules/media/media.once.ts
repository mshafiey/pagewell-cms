import { type CreateMediaInput, MCP_MAX_UPLOAD_BYTES, type Media } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { aiCreatedIds } from "../audit/audit.repo.js";
import { assertMayAddContent } from "../content-guard.js";
import { tryFixOwnAlt } from "./media.alt.js";
import { findMediaByHash } from "./media.repo.js";
import { checkFile, normalizeAlt, uploadMedia } from "./media.service.js";
import { isWholeFile } from "./media.whole.js";

async function sha256Hex(body: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(body)));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const CUT_OFF = "The file is broken or cut off";

/** `altRefused`: the same file came with other alt texts and they could not be changed (the reason). */
export type UploadOnce = {
  media: Media & { aiMade: boolean };
  existing: boolean;
  altChanged?: boolean;
  altRefused?: string;
};

const sameAlt = (a: Media["alt"], b: Media["alt"]) =>
  a.length === b.length && a.every((x) => b.some((y) => y.locale === x.locale && y.alt === x.alt));

/**
 * The AI's upload. The same bytes again give the earlier media (`existing`), with no new file
 * or row. Only for small files (the MCP limit): hashing a big admin upload would cost too much CPU.
 */
export async function uploadMediaOnce(
  deps: Deps,
  actor: Actor,
  input: CreateMediaInput,
  body: ArrayBuffer,
): Promise<UploadOnce> {
  requirePermission(actor, "media:create");
  await assertMayAddContent(deps);
  // The earlier media is shown to the caller, so the caller must be allowed to read the library.
  requirePermission(actor, "media:read");
  if (body.byteLength > MCP_MAX_UPLOAD_BYTES) throw new AppError("payload_too_large", "File too large");
  // Before the same-file answer, so the same bytes sent with a wrong type are refused, not "already there".
  checkFile(body, input.mimeType, input.size);
  // A file cut in the middle has a good header. Only here: the AI's files are small and made by a
  // program; a person's upload comes whole from the browser and may carry other data after the image.
  if (!isWholeFile(body, input.mimeType)) {
    throw new AppError("validation", CUT_OFF, { file: [CUT_OFF] });
  }
  const hash = await sha256Hex(body);
  const old = await findMediaByHash(deps.db, hash);
  if (old) {
    const ai = await aiCreatedIds(deps.db, "media", [old.id]);
    const aiMade = ai.has(old.id);
    const alt = normalizeAlt(input.alt);
    // The same file with new alt texts is an alt fix, under the rule of `update_media_alt`.
    if (alt.length === 0 || sameAlt(alt, old.alt)) return { media: { ...old, aiMade }, existing: true };
    const fixed = await tryFixOwnAlt(deps, actor, old, alt);
    return {
      media: { ...fixed.media, aiMade },
      existing: true,
      altChanged: !fixed.refused,
      altRefused: fixed.refused,
    };
  }
  const media = await uploadMedia(deps, actor, input, body, hash);
  return { media: { ...media, aiMade: actor.type === "ai" }, existing: false };
}
