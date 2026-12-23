import { Injectable, inject, signal } from "@angular/core";
import type { List, ListSummary, SiteChange } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { DRAFT, SiteDraftStore } from "../../shared/site-draft.store";

interface OpenList {
  id: string;
  rev: string;
  data: List;
}

/** Lists in the test preview (31.6, ADR 0122). Every change is a step of the preview; visitors see it after Apply. */
@Injectable({ providedIn: "root" })
export class ListsStore {
  private readonly api = inject(ApiClient);
  private readonly preview = inject(SiteDraftStore);
  readonly lists = signal<ListSummary[] | null>(null);
  readonly current = signal<OpenList | null>(null);
  /** The list the owner chose last: an answer for an older choice is dropped. */
  private wanted: string | null = null;

  async load(): Promise<void> {
    const [lists] = await Promise.all([
      firstValueFrom(this.api.get<ListSummary[]>(`${DRAFT}/lists`)),
      this.preview.load(),
    ]);
    this.lists.set(lists);
  }

  async open(id: string | null): Promise<void> {
    this.wanted = id;
    if (id !== this.current()?.id) this.current.set(null);
    if (id === null) return;
    const part = await firstValueFrom(
      this.api.get<{ rev: string; data: List }>(`${DRAFT}/part?key=list:${id}`),
    );
    if (this.wanted === id) this.current.set({ id, rev: part.rev, data: part.data });
  }

  /** Sends changes with the version of the open list, so nobody overwrites what they did not see. */
  async change(changes: SiteChange[]): Promise<void> {
    const open = this.current();
    const seen = open ? { [`list:${open.id}`]: open.rev } : {};
    await this.preview.change(changes, seen);
    await this.load();
  }

  async undo(step: string): Promise<void> {
    await this.preview.undo(step);
    await this.load();
  }

  async apply(step: string): Promise<void> {
    await this.preview.apply(step);
    await this.load();
  }
}
