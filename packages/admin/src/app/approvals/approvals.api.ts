import type { ApprovalItem, ApprovalList } from "@pagewell/schemas";
import type { Api } from "../core/api";

type Request = { path: string; body: Record<string, unknown> };

export const listApprovals = (api: Api) => api.get<ApprovalList>("approvals");

/** Whether this screen can answer the item. The profile draft is answered on its own screen. */
export const canAnswer = (item: ApprovalItem): boolean =>
  item.id !== null && (item.type === "post" || item.type === "page" || item.type === "proposal");

/** Approve: the version in the list goes live (a newer one is refused); a proposal (a category, a tag) is made. */
export function approveRequest(item: ApprovalItem): Request {
  const id = encodeURIComponent(item.id ?? "");
  if (item.type === "proposal") {
    return { path: `proposals/${id}/approve`, body: { updatedAt: item.proposal?.updatedAt ?? item.at } };
  }
  return { path: `${item.type}s/${id}/transition`, body: { to: "published", baseRevision: item.updatedAt } };
}

/** Send back: a post or page goes back to draft with the reason; a proposal goes back to the AI. */
export function sendBackRequest(item: ApprovalItem, note: string): Request {
  const id = encodeURIComponent(item.id ?? "");
  if (item.type === "proposal") return { path: `proposals/${id}/send-back`, body: { note } };
  return { path: `${item.type}s/${id}/transition`, body: { to: "draft", note } };
}
