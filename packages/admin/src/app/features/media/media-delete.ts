import type { Media } from "@pagewell/schemas";

/** The delete confirm in plain words: where the file is used, and that there is no way back. */
export function deleteMessage(media: Pick<Media, "filename">, uses: readonly string[]): string {
  const used =
    uses.length > 0
      ? `It is used in ${uses.map((name) => `“${name}”`).join(", ")}. It will be gone from there too.`
      : "It is not used in any post, page or list.";
  return `Delete ${media.filename}? ${used} This cannot be undone.`;
}
