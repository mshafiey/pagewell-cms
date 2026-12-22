import { type CreateMediaInput, type Media, variantKey } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { type PreparedImage, prepareImage } from "./resize";

type Prepare = (file: Blob) => Promise<PreparedImage>;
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

function postOriginal(api: Api, file: File, pixels: PixelSize, alt: CreateMediaInput["alt"] = []) {
  const meta = { filename: cleanFilename(file.name), mimeType: file.type, size: file.size, ...pixels, alt };
  return api.upload<Media>("POST", `media?meta=${encodeURIComponent(JSON.stringify(meta))}`, file);
}

/**
 * Uploads a photo, then its smaller copies one by one (ADR 0040). A refused copy (quota, too late, a
 * network error) ends the copies but not the upload: pages then show the original alone.
 */
export async function uploadImage(
  api: Api,
  file: File,
  alt: CreateMediaInput["alt"] = [],
  prepare: Prepare = prepareImage,
): Promise<Media> {
  const { width, height, copies } = await prepare(file);
  let media = await postOriginal(api, file, { width, height }, alt);
  for (const copy of copies) {
    try {
      media = await api.upload<Media>(
        "PUT",
        `media/${encodeURIComponent(media.id)}/variants/${copy.width}`,
        copy.blob,
      );
    } catch {
      break;
    }
  }
  return media;
}

/** Any library file: a photo with its smaller copies, a PDF as it is. */
export const uploadFile = (api: Api, file: File, prepare: Prepare = prepareImage): Promise<Media> =>
  file.type.startsWith("image/")
    ? uploadImage(api, file, [], prepare)
    : postOriginal(api, file, { width: null, height: null });
