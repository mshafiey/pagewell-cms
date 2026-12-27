import { type CreateMediaInput, type Media, variantKey, variantWidthsFor } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { browserImages, type ImageTools } from "./resize";

export type MediaPage = { items: Media[]; nextCursor: string | null };

export const listMedia = (api: Api, cursor?: string | null) =>
  api.get<MediaPage>(`media?limit=48${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);

export const readMedia = (api: Api, id: string) => api.get<Media>(`media/${encodeURIComponent(id)}`);

/**
 * A file name the server takes: letters, digits, spaces and `._()-` only, no leading dot. A phone
 * names photos with `:` or `#` at times; those become `-` instead of a refused upload.
 */
export function cleanFilename(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} ._()-]/gu, "-")
    .replace(/^\.+/, "");
  return cleaned.slice(-200) || "file";
}

/** Where the admin shows a photo small: its 480 px copy when it has one, else the file itself. */
export const thumbnailUrl = (media: Media) =>
  `/${media.variants.includes(480) ? variantKey(media.key, 480) : media.key}`;

type PixelSize = { width: number | null; height: number | null };

const metaOf = (file: File, pixels: PixelSize, alt: CreateMediaInput["alt"]) =>
  encodeURIComponent(
    JSON.stringify({
      filename: cleanFilename(file.name),
      mimeType: file.type,
      size: file.size,
      ...pixels,
      alt,
    }),
  );

/** The copies a stored photo still lacks: none when the server made them (ADR 0107). */
export const missingCopies = (media: Pick<Media, "width" | "variants">) =>
  variantWidthsFor(media.width ?? 0).filter((w) => !media.variants.includes(w));

/**
 * Sends the copies the server did not make, one by one (ADR 0040). A refused copy (quota, too late,
 * a network error) ends the copies but not the upload: pages then show the photo with what it has.
 */
export async function sendMissingCopies(
  api: Api,
  stored: Media,
  file: File,
  images: ImageTools = browserImages,
): Promise<Media> {
  const missing = missingCopies(stored);
  if (missing.length === 0) return stored;
  let media = stored;
  try {
    for (const copy of await images.copies(file, missing)) {
      media = await api.upload<Media>(
        "PUT",
        `media/${encodeURIComponent(media.id)}/variants/${copy.width}`,
        copy.blob,
      );
    }
  } catch {
    // The photo is stored: what is missing is only a smaller copy.
  }
  return media;
}

type UploadOptions = {
  alt?: CreateMediaInput["alt"];
  /** The id of the library file this one is a new version of. */
  replaces?: string;
  images?: ImageTools;
};

const send = (api: Api, file: File, meta: string, replaces?: string) =>
  replaces
    ? api.upload<Media>("PUT", `media/${encodeURIComponent(replaces)}/file?meta=${meta}`, file)
    : api.upload<Media>("POST", `media?meta=${meta}`, file);

/**
 * Uploads a photo as it is. One too large for the library is fitted first. The server makes the
 * smaller copies; where it cannot, this browser does.
 */
export async function uploadImage(api: Api, file: File, options: UploadOptions = {}): Promise<Media> {
  const { alt = [], replaces, images = browserImages } = options;
  const photo = await images.fit(file);
  const stored = await send(api, photo, metaOf(photo, await images.size(photo), alt), replaces);
  return sendMissingCopies(api, stored, photo, images);
}

/** Any library file: a photo with its smaller copies, a PDF as it is. */
export const uploadFile = (api: Api, file: File, options: UploadOptions = {}): Promise<Media> =>
  file.type === "application/pdf"
    ? send(api, file, metaOf(file, { width: null, height: null }, options.alt ?? []), options.replaces)
    : uploadImage(api, file, options);
