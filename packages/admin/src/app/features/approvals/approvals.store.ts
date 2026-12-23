import { computed, Injectable, inject, signal } from "@angular/core";
import type { ApprovalItem, ApprovalList } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { Auth } from "../../core/auth";

/** 24.16, 24.17: a proposed change to a live post or page: checked on the review screen (it shows the difference), not on a card. */
export const isLiveChange = (item: ApprovalItem): boolean =>
  item.type === "proposal" && !!item.proposal && item.proposal.kind in LIVE_CHANGE_LABEL;
/** The words for such a change, by what it changes. */
export const LIVE_CHANGE_LABEL = {
  post_change: "Change to a live post",
  page_change: "Change to a live page",
} as const;
export const liveChangeLabel = (item: ApprovalItem): string =>
  LIVE_CHANGE_LABEL[item.proposal?.kind === "page_change" ? "page_change" : "post_change"];

/** Where a waiting item opens. */
export function approvalLink(item: ApprovalItem): string[] {
  if (item.type === "proposal") return ["/approvals"];
  if (item.type === "profile" || !item.id) return ["/business"];
  return [item.type === "post" ? "/posts" : "/pages", item.id];
}

/** 19.4: everything that waits for this person (posts and pages in review, the Business and voice draft). */
@Injectable({ providedIn: "root" })
export class ApprovalsStore {
  private readonly api = inject(ApiClient);
  private readonly user = inject(Auth).user;
  /** A list belongs to the person it was read for: after somebody else signs in, nobody sees it any more. */
  private readonly read = signal<{ userId: string | undefined; list: ApprovalList } | null>(null);
  /** `null` until loaded, and for people who approve nothing (the API refuses them): the card stays hidden. */
  readonly list = computed(() => {
    const read = this.read();
    return read && read.userId === this.user()?.userId ? read.list : null;
  });
  readonly failed = signal(false);
  /** "3" or "40+": what the dashboard card shows. */
  readonly count = computed(() => {
    const list = this.list();
    return list ? `${list.items.length}${list.more ? "+" : ""}` : null;
  });

  private pending: { userId: string | undefined; done: Promise<void> } | null = null;

  /** The menu and the home screen both ask at the start: one request serves both. */
  load(): Promise<void> {
    const userId = this.user()?.userId;
    if (this.pending && this.pending.userId === userId) return this.pending.done;
    const mine = { userId, done: this.fetch(userId) };
    this.pending = mine;
    return mine.done.finally(() => {
      if (this.pending === mine) this.pending = null;
    });
  }

  /** 24.13: yes to what the AI suggested: it is created with this person's rights. Then the list is read again. */
  async approveProposal(id: string, updatedAt: string): Promise<void> {
    await firstValueFrom(this.api.post(`proposals/${id}/approve`, { updatedAt }));
    await this.load();
  }

  /** 24.13: back to the AI with a note; nothing is created. */
  async sendBackProposal(id: string, note: string): Promise<void> {
    await firstValueFrom(this.api.post(`proposals/${id}/send-back`, { note }));
    await this.load();
  }

  private async fetch(userId: string | undefined): Promise<void> {
    const isCurrent = () => this.user()?.userId === userId;
    this.failed.set(false);
    try {
      const list = await firstValueFrom(this.api.get<ApprovalList>("approvals"));
      if (isCurrent()) this.read.set({ userId, list });
    } catch {
      if (!isCurrent()) return;
      this.read.set(null);
      this.failed.set(true);
    }
  }
}
