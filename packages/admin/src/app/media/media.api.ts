import type { CreateMediaInput, Media } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { type PreparedImage, prepareImage } from "./resize";

type Prepare = (file: Blob) => Promise<PreparedImage>;

/**
 * Uploads a photo, then its smaller copies one by one. A refused copy (quota, too late, a network
 * error) ends the copies but not the upload: pages then show the original alone.
 */
export async function uploadImage(
  api: Api,
  file: File,
  alt: CreateMediaInput["alt"] = [],
  prepare: Prepare = prepareImage,
): Promise<Media> {
  const { width, height, copies } = await prepare(file);
  const meta = { filename: file.name, mimeType: file.type, size: file.size, width, height, alt };
  let media = await api.upload<Media>("POST", `media?meta=${encodeURIComponent(JSON.stringify(meta))}`, file);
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
