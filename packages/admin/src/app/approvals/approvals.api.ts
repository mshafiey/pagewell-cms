import type { ApprovalItem, ApprovalList, MenuItem, ReviewChange, ReviewChanges } from "@pagewell/schemas";
import type { Api } from "../core/api";

type Request = { path: string; body: Record<string, unknown> };
/** What an item changes; `updatedAt` is the version these lines show. */
export type Changes = Pick<ReviewChanges, "languages" | "other" | "updatedAt" | "changedAt" | "old">;

export const listApprovals = (api: Api) => api.get<ApprovalList>("approvals");

/** Whether this screen can answer the item. The profile draft is answered on its own screen. */
export const canAnswer = (item: ApprovalItem): boolean =>
  item.id !== null && (item.type === "post" || item.type === "page" || item.type === "proposal");

/** Where the server compares the item with the live one; null = the list itself has all of it. */
export function changesPath(item: ApprovalItem): string | null {
  const id = encodeURIComponent(item.id ?? "");
  if (item.type === "post" || item.type === "page") return `approvals/${item.type}/${id}/changes`;
  const kind = item.proposal?.kind;
  return kind === "post_change" || kind === "page_change" ? `proposals/${id}/changes` : null;
}

const link = (l: Pick<MenuItem, "label" | "target">): string =>
  `${l.label} (${l.target.kind === "url" ? l.target.href : l.target.kind})`;
const menuLines = (items: MenuItem[]): string[] =>
  items.flatMap((i) => [link(i), ...i.children.map((c) => `– ${link(c)}`)]);

/** A proposed menu, category or tag, as the same lines the server makes for the rest. */
export function listedChanges(item: ApprovalItem): Changes {
  const { updatedAt = item.at, data } = item.proposal ?? {};
  const old = item.old === true;
  if (data && "items" in data) {
    const links: ReviewChange = {
      label: "Links",
      kind: "changed",
      before: menuLines(data.before),
      after: menuLines(data.items),
    };
    return { updatedAt, old, other: [], languages: [{ locale: data.locale, changes: [links] }] };
  }
  const names = data && "translations" in data ? data.translations : [];
  const languages = names.map(({ locale, name, slug }) => ({
    locale,
    changes: [{ label: "Name and address", kind: "new" as const, before: [], after: [name, slug] }],
  }));
  return { updatedAt, old, other: [], languages };
}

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
