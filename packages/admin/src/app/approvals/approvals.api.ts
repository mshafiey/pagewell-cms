import type { ApprovalItem, ApprovalList, Locale, WaitingPagePreview } from "@pagewell/schemas";
import type { Api } from "../core/api";

type Request = { path: string; body: Record<string, unknown> };

export const listApprovals = (api: Api) => api.get<ApprovalList>("approvals");

/** A waiting page as visitors will see it; without `locale` in its first language. */
export const readPagePreview = (api: Api, id: string, locale?: Locale) =>
  api.get<WaitingPagePreview>(
    `approvals/page/${encodeURIComponent(id)}/preview${locale ? `?locale=${locale}` : ""}`,
  );

/** Whether this screen can answer the item. The profile draft is answered on its own screen. */
export const canAnswer = (item: ApprovalItem): boolean =>
  item.id !== null && (item.type === "post" || item.type === "page" || item.type === "proposal");

/** Approve: only the version the person saw goes live, a newer one is refused. A proposal (a category, a tag) is made. */
export function approveRequest(item: ApprovalItem, version: string): Request {
  const id = encodeURIComponent(item.id ?? "");
  if (item.type === "proposal") return { path: `proposals/${id}/approve`, body: { updatedAt: version } };
  return { path: `${item.type}s/${id}/transition`, body: { to: "published", baseRevision: version } };
}

/** Send back: a post or page goes back to draft with the reason; a proposal goes back to the AI. */
export function sendBackRequest(item: ApprovalItem, note: string): Request {
  const id = encodeURIComponent(item.id ?? "");
  if (item.type === "proposal") return { path: `proposals/${id}/send-back`, body: { note } };
  return { path: `${item.type}s/${id}/transition`, body: { to: "draft", note } };
}
