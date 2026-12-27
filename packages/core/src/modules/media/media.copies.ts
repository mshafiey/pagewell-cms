import { type Media, variantWidthsFor } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { siteVersionBump } from "../live/site-version.js";
import { claimVariantWidth, findMedia, listPhotosAfter, releaseVariantWidth } from "./media.repo.js";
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

/** The copies a photo should have and has not. */
const missingWidths = (media: Pick<Media, "width" | "variants" | "mimeType">) =>
  media.mimeType === "application/pdf"
    ? []
    : variantWidthsFor(media.width ?? 0).filter((w) => !media.variants.includes(w));

/**
 * Makes and stores every copy that is narrower than the photo and not there yet. The width is
 * claimed in the row first, as for a copy from the browser, so each width is stored once and the
 * two ways never write the same file. Returns the row as it is afterwards.
 */
export async function makeCopies(deps: Deps, media: Media, body: ArrayBuffer): Promise<Media> {
  const { pictures } = deps;
  const widths = missingWidths(media);
  if (!pictures || widths.length === 0) return media;
  await Promise.all(
    widths.map(async (width) => {
      try {
        const copy = await pictures.resize(body, media.mimeType, width);
        if (!fits(copy, media)) return deps.log.warn("media.copy_refused", { id: media.id, width });
        if (!(await claimVariantWidth(deps.db, media, width, copy.byteLength))) return;
        try {
          await deps.storage.put(
            variantKey(media.key, width),
            copy,
            httpMetadataFor(media.mimeType, media.filename),
          );
        } catch (error) {
          await releaseVariantWidth(deps.db, media, width, copy.byteLength);
          throw error;
        }
      } catch (error) {
        deps.log.warn("media.copy_failed", { id: media.id, width, error });
      }
    }),
  );
  try {
    return (await findMedia(deps.db, media.id)) ?? media;
  } catch (error) {
    // The photo is stored: a failed read of its new copies must not turn the upload into an error.
    deps.log.warn("media.copy_failed", { id: media.id, error });
    return media;
  }
}

/** Where the job below is in the library: the id of the last photo it looked at, or `done`. */
export const COPIES_CURSOR_KEY = "jobs:media-copies";
const DONE = "done";
/** A finished round starts again after a week: a copy that failed once gets another try. */
const ROUND_SECONDS = 7 * 24 * 3600;
// One run stays small: about 16 queries (ADR 0085), and one photo in memory at a time.
const LOOK_AT = 25;
const PHOTOS_PER_RUN = 3;

/**
 * Scheduled job: gives the photos already in the library their missing copies, a few per run, oldest
 * first (ADR 0107). Photos stored before the server made copies, and copies that failed at upload.
 * Returns the count of copies made; 0 when there is nothing to do, or the platform cannot make them.
 */
export async function makeMissingCopies(deps: Deps): Promise<number> {
  if (!deps.pictures) return 0;
  const cursor = (await deps.kv.get(COPIES_CURSOR_KEY)) ?? "";
  if (cursor === DONE) return 0;
  const rows = await listPhotosAfter(deps.db, cursor, LOOK_AT);
  const todo = rows.filter((row) => missingWidths(row).length > 0).slice(0, PHOTOS_PER_RUN);
  // Past the last photo taken now; the rest of the page when none of it needs a copy.
  const reached = todo.length === PHOTOS_PER_RUN ? todo.at(-1) : rows.at(-1);
  let made = 0;
  for (const row of todo) {
    try {
      const file = await deps.storage.get(row.key);
      if (!file) continue;
      const body = await new Response(file.body).arrayBuffer();
      const after = await makeCopies(deps, { ...row, alt: [] }, body);
      made += after.variants.length - row.variants.length;
    } catch (error) {
      // One unreadable file must not hold up the photos after it: it gets another try next round.
      deps.log.warn("media.copy_failed", { id: row.id, error });
    }
  }
  // The pages that show these photos are stored with their old list of copies: make them stale.
  if (made > 0) await siteVersionBump(deps.db, deps.clock.now());
  const next = rows.length < LOOK_AT && reached === rows.at(-1) ? DONE : (reached?.id ?? DONE);
  await deps.kv.put(COPIES_CURSOR_KEY, next, { expirationTtl: ROUND_SECONDS });
  return made;
}
