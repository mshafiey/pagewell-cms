import type { Media, MediaUse } from "@pagewell/schemas";

/** Where a click on a use leads. An entry of an app has no address here: only its app knows its screen. */
export function useLink({ kind, id }: MediaUse): { path: string[]; query?: Record<string, string> } | null {
  if (kind === "site") return { path: ["/edit"] };
  if (!id) return null;
  if (kind === "post") return { path: ["/posts", id] };
  if (kind === "page") return { path: ["/edit"], query: { page: id } };
  return kind === "list" ? { path: ["/lists"], query: { list: id } } : null;
}

const KINDS: Record<MediaUse["kind"], string> = {
  post: "Post",
  page: "Page",
  list: "List",
  item: "App",
  site: "Website",
};
export const useKind = ({ kind }: MediaUse): string => KINDS[kind];

const kindIn = (kind: MediaUse["kind"]) =>
  kind === "post" || kind === "page" || kind === "list" ? `the ${kind} ` : "";

/** The delete confirm in plain words: where the file is used, and that there is no way back. */
export function deleteMessage(media: Pick<Media, "filename">, uses: readonly MediaUse[]): string {
  const used =
    uses.length > 0
      ? `It is used in ${uses.map((use) => `${kindIn(use.kind)}“${use.name}”`).join(", ")}. It will be gone from there too.`
      : "It is not used in any post, page or list.";
  return `Delete ${media.filename}? ${used} This cannot be undone.`;
}
