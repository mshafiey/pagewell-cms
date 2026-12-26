import { computed, Injectable, inject, signal } from "@angular/core";
import type { AuditEntry, Post, PostCounts, WaitingCount } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";

interface Page<T> {
  items: T[];
}

/**
 * Dashboard data. Every part loads on its own: a part that fails (or that the role may not read, like
 * the audit log) stays `null` and its card is hidden. Nothing is made up.
 */
@Injectable({ providedIn: "root" })
export class DashboardStore {
  private readonly api = inject(ApiClient);
  readonly counts = signal<PostCounts | null>(null);
  readonly drafts = signal<Post[] | null>(null);
  readonly pageCounts = signal<PostCounts | null>(null);
  readonly categories = signal<number | null>(null);
  /** Newest audit rows; `null` without `audit:read`. */
  readonly activity = signal<AuditEntry[] | null>(null);

  /** What waits in the apps, only numbers above 0 (ADR 0105). */
  readonly waiting = signal<WaitingCount[]>([]);

  /** Drafts an AI assistant created or changed (seen in the loaded audit rows). */
  readonly aiDrafts = computed(() => {
    const ids = new Set(
      (this.activity() ?? []).filter((e) => e.viaAi && e.targetType === "post").map((e) => e.targetId),
    );
    return (this.drafts() ?? []).filter((p) => ids.has(p.id));
  });

  /** True when nothing loaded at all (API down), so the page can say so. */
  readonly failed = signal(false);

  /** `readsLog`: the activity log is for owners and admins only. */
  async load(readsLog: boolean): Promise<void> {
    const get = <T>(path: string) => firstValueFrom(this.api.get<T>(path)).catch(() => null);
    const items = <T>(path: string) => get<Page<T>>(path).then((p) => p?.items ?? null);
    const size = (path: string) => get<unknown[]>(path).then((l) => l?.length ?? null);
    const [counts, drafts, activity, pageCounts, categories, waiting] = await Promise.all([
      get<PostCounts>("posts/counts"),
      items<Post>("posts?status=draft&limit=20"),
      readsLog ? items<AuditEntry>("audit?limit=50") : null,
      get<PostCounts>("pages/counts"),
      size("categories"),
      items<WaitingCount>("plugins/waiting"),
    ]);
    this.pageCounts.set(pageCounts);
    this.categories.set(categories);
    this.waiting.set(waiting ?? []);
    this.counts.set(counts);
    this.drafts.set(drafts);
    this.activity.set(activity);
    this.failed.set(!counts && !drafts && !activity && !pageCounts);
  }
}
