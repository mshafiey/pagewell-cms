import { Injectable, inject, signal } from "@angular/core";
import type { ApprovalItem } from "@pagewell/schemas";
import { Api } from "../core/api";
import { listApprovals } from "./approvals.api";

/** What waits for this person, shared by the menu, the home screen and Approvals, so an answer shows in all at once. */
@Injectable({ providedIn: "root" })
export class Waiting {
  private readonly api = inject(Api);
  readonly items = signal<ApprovalItem[] | null>(null);
  private loading: Promise<void> | null = null;

  /** Reads the list; the menu and the home screen, asking at the same time, share one request. */
  load(): Promise<void> {
    this.loading ??= listApprovals(this.api)
      .then(({ items }) => this.items.set(items))
      .finally(() => {
        this.loading = null;
      });
    return this.loading;
  }
}
