import type {
  CreatedPreviewLink,
  GuestAnswerList,
  GuestDecision,
  PreviewLink,
  PreviewTargetKind,
} from "@pagewell/schemas";
import type { Api } from "../core/api";

/** The draft a guest preview link shows. */
export type PreviewTarget = { kind: PreviewTargetKind; id: string };

export const listPreviewLinks = (api: Api, { kind, id }: PreviewTarget) =>
  api.get<PreviewLink[]>(`preview-links?kind=${kind}&id=${encodeURIComponent(id)}`);

/** `asksAnswer`: the guest may also approve the draft or ask for changes, once (ADR 0061). */
export const createPreviewLink = (
  api: Api,
  target: PreviewTarget,
  locale: string,
  days: number,
  asksAnswer = false,
) => api.post<CreatedPreviewLink>("preview-links", { ...target, locale, days, asksAnswer });

export const listGuestAnswers = (api: Api, { kind, id }: PreviewTarget) =>
  api.get<GuestAnswerList>(`preview-links/answers?kind=${kind}&id=${encodeURIComponent(id)}`);

/** What a guest answered, as the list shows it: whole words, never built from pieces. */
export const DECISION_LABEL: Readonly<Record<GuestDecision, string>> = {
  approve: "Approved",
  changes: "Asked for changes",
};

export const revokePreviewLink = (api: Api, linkId: string) =>
  api.delete<{ ok: true }>(`preview-links/${encodeURIComponent(linkId)}`);

/** The whole address to give a guest: the admin host serves guest previews. */
export const previewAddress = (path: string, origin = location.origin) => new URL(path, origin).href;

/** The language a new link shows: the person's choice while it is still offered, else the first one. */
export const keepLocale = (locales: readonly string[], picked: string): string =>
  locales.includes(picked) ? picked : (locales[0] ?? "");
