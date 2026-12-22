import type { ContentStatus, Page, Post } from "@pagewell/schemas";
import type { Api } from "../core/api";

/** Posts and pages: their state and their trash work the same, each under its own address in the admin API. */
export type ContentKind = "posts" | "pages";
export type Content = Post | Page;
export type TrashList = { items: Content[]; nextCursor: string | null };

const path = (kind: ContentKind, id: string) => `${kind}/${encodeURIComponent(id)}`;

/** `publishAt` goes with `scheduled` only: the time the post goes live by itself. */
export type ContentMove = { to: ContentStatus; publishAt?: string };

/** Moves the version this person sees to another state: `published` makes it live. */
export const moveContent = <T extends Content>(
  api: Api,
  kind: ContentKind,
  entry: T,
  { to, publishAt }: ContentMove,
) => api.post<T>(`${path(kind, entry.id)}/transition`, { to, publishAt, baseRevision: entry.updatedAt });

export const listTrash = (api: Api, kind: ContentKind, cursor?: string | null) =>
  api.get<TrashList>(`${kind}?limit=50&trashed=true${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);

/** The server refuses what is live or scheduled. */
export const trashContent = (api: Api, kind: ContentKind, id: string) =>
  api.post<void>(`${path(kind, id)}/trash`);
export const restoreContent = (api: Api, kind: ContentKind, id: string) =>
  api.post<void>(`${path(kind, id)}/restore`);
/** Deletes a post or page of the trash for good. */
export const deleteContent = (api: Api, kind: ContentKind, id: string) => api.delete<void>(path(kind, id));

/** The server deletes a part of the trash per call and says when `more` is left. */
export async function emptyTrash(api: Api, kind: ContentKind): Promise<void> {
  while ((await api.delete<{ more: boolean }>(`${kind}/trash`)).more);
}
