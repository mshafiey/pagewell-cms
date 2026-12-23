import { Injectable, inject, signal } from "@angular/core";
import type { AuditEntry } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";

export interface AuditFilters {
  actorId?: string;
  action?: string;
  from?: string;
  to?: string;
  viaAi?: boolean;
}

interface AuditPage {
  items: AuditEntry[];
  nextCursor: string | null;
}

function toQuery(filters: AuditFilters, cursor: string | null): string {
  const params = new URLSearchParams({ limit: "50" });
  if (filters.actorId) params.set("actorId", filters.actorId);
  if (filters.action) params.set("action", filters.action);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

/** Audit log list. The API has no "via AI" filter, so that one is applied to the loaded rows. */
@Injectable({ providedIn: "root" })
export class AuditStore {
  private readonly api = inject(ApiClient);
  readonly items = signal<AuditEntry[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  async load(filters: AuditFilters, more = false): Promise<void> {
    this.error.set(null);
    if (!more) this.items.set([]);
    try {
      const cursor = more ? this.nextCursor() : null;
      const page = await firstValueFrom(this.api.get<AuditPage>(`audit?${toQuery(filters, cursor)}`));
      const rows = filters.viaAi ? page.items.filter((e) => e.viaAi) : page.items;
      this.items.set(more ? [...this.items(), ...rows] : rows);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.error.set("Could not load the audit log.");
    }
  }
}
