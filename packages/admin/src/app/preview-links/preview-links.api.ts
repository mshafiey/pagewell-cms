import type { CreatedPreviewLink, PreviewLink, PreviewTargetKind } from "@pagewell/schemas";
import type { Api } from "../core/api";

/** The draft a guest preview link shows. */
export type PreviewTarget = { kind: PreviewTargetKind; id: string };

export const listPreviewLinks = (api: Api, { kind, id }: PreviewTarget) =>
  api.get<PreviewLink[]>(`preview-links?kind=${kind}&id=${encodeURIComponent(id)}`);

export const createPreviewLink = (api: Api, target: PreviewTarget, locale: string, days: number) =>
  api.post<CreatedPreviewLink>("preview-links", { ...target, locale, days });

export const revokePreviewLink = (api: Api, linkId: string) =>
  api.delete<{ ok: true }>(`preview-links/${encodeURIComponent(linkId)}`);

/** The whole address to give a guest: the admin host serves guest previews. */
export const previewAddress = (path: string, origin = location.origin) => new URL(path, origin).href;
