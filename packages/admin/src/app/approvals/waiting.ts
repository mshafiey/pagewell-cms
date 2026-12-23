import { computed, Injectable, inject, signal } from "@angular/core";
import type { ApprovalItem } from "@pagewell/schemas";
import { Api } from "../core/api";
import { Auth } from "../core/auth";
import { listApprovals } from "./approvals.api";

type Read = { userId: string | undefined; items: ApprovalItem[] };

/**
 * What waits for this person, shared by the menu, the home screen and Approvals, so an answer shows in all at
 * once. A list belongs to the person it was read for: after somebody else signs in, nobody sees it any more.
 */
@Injectable({ providedIn: "root" })
export class Waiting {
  private readonly api = inject(Api);
  private readonly user = inject(Auth).user;
  private readonly read = signal<Read | null>(null);
  private loading: { userId: string | undefined; done: Promise<void> } | null = null;
  /** Null until the list of this person is known. */
  readonly items = computed(() => {
    const read = this.read();
    return read && read.userId === this.user()?.userId ? read.items : null;
  });
  /** The list could not load. */
  readonly failed = signal(false);

  set(items: ApprovalItem[], userId = this.user()?.userId): void {
    this.failed.set(false);
    this.read.set({ userId, items });
  }

  /** Reads the list; the menu and the home screen, asking at the same time, share one request. Never rejects. */
  load(): Promise<void> {
    const userId = this.user()?.userId;
    if (this.loading?.userId === userId && this.loading) return this.loading.done;
    const mine = { userId, done: this.fetch(userId) };
    this.loading = mine;
    return mine.done.finally(() => {
      if (this.loading === mine) this.loading = null;
    });
  }

  private async fetch(userId: string | undefined): Promise<void> {
    const isCurrent = () => this.user()?.userId === userId;
    try {
      const { items } = await listApprovals(this.api);
      if (isCurrent()) this.set(items, userId);
    } catch {
      if (isCurrent()) this.failed.set(true);
    }
  }
}
