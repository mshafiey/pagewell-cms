import { type Media, variantWidthsFor } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { claimVariantWidth, findMedia, releaseVariantWidth } from "./media.repo.js";
import { httpMetadataFor, sniffMimeType, variantKey } from "./media.rules.js";

// The smaller copies of a photo, made on the server right after it is stored (ADR 0107). Every way a
// photo comes in passes here: the admin, an app's form, the AI's uploads, the upload link, a replace.
// Never fatal: the photo itself is stored already, and a page shows it without the missing copies.

/** Whether `copy` is a photo of the original's type and not larger than it. */
function fits(copy: ArrayBuffer, media: Media): boolean {
  if (copy.byteLength === 0 || copy.byteLength > media.size) return false;
  const head = new Uint8Array(copy, 0, Math.min(64, copy.byteLength));
  return sniffMimeType(head) === media.mimeType;
}

/**
 * Makes and stores every copy that is narrower than the photo and not there yet. The width is
 * claimed in the row first, as for a copy from the browser, so each width is stored once and the
 * two ways never write the same file. Returns the row as it is afterwards.
 */
export async function makeCopies(deps: Deps, media: Media, body: ArrayBuffer): Promise<Media> {
  const { pictures } = deps;
  if (!pictures || !media.width || media.mimeType === "application/pdf") return media;
  const widths = variantWidthsFor(media.width).filter((w) => !media.variants.includes(w));
  if (widths.length === 0) return media;
  await Promise.all(
    widths.map(async (width) => {
      try {
        const copy = await pictures.resize(body, media.mimeType, width);
        if (!fits(copy, media)) return deps.log.warn("media.copy_refused", { id: media.id, width });
        if (!(await claimVariantWidth(deps.db, media.id, width))) return;
        try {
          await deps.storage.put(
            variantKey(media.key, width),
            copy,
            httpMetadataFor(media.mimeType, media.filename),
          );
        } catch (error) {
          await releaseVariantWidth(deps.db, media.id, width);
          throw error;
        }
      } catch (error) {
        deps.log.warn("media.copy_failed", { id: media.id, width, error });
      }
    }),
  );
  return (await findMedia(deps.db, media.id)) ?? media;
}
