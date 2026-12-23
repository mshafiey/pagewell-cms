import { Injectable, inject, signal } from "@angular/core";
import type { Message, MessageKind, MessageStatus } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { NewMessages } from "../../messages/new-messages";

export type MessageFilter = { kind: MessageKind; status: MessageStatus; q: string };

/** Visitor messages and newsletter sign-ups (31.21). */
@Injectable({ providedIn: "root" })
export class MessagesStore {
  private readonly api = inject(ApiClient);
  /** The numbers in the menu. */
  private readonly counts = inject(NewMessages);
  readonly items = signal<Message[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  async load(filter: MessageFilter): Promise<void> {
    this.error.set(null);
    this.loading.set(true);
    const params = new URLSearchParams({ kind: filter.kind, status: filter.status });
    if (filter.q.trim()) params.set("q", filter.q.trim());
    try {
      const page = await firstValueFrom(this.api.get<{ items: Message[] }>(`messages?${params}`));
      this.items.set(page.items);
    } catch {
      this.error.set("Could not load the messages.");
    } finally {
      this.loading.set(false);
    }
  }

  /** Moves a message to the other list, so it leaves the one on screen. */
  async setStatus(id: string, status: MessageStatus): Promise<void> {
    try {
      await firstValueFrom(this.api.put(`messages/${id}`, { status }));
      this.items.set(this.items().filter((m) => m.id !== id));
      void this.counts.load().catch(() => {});
    } catch {
      this.error.set("Could not change the message.");
    }
  }

  /** Deletes a message for good (audited on the server). */
  async remove(id: string): Promise<void> {
    try {
      await firstValueFrom(this.api.delete(`messages/${id}`));
      this.items.set(this.items().filter((m) => m.id !== id));
      void this.counts.load().catch(() => {});
    } catch {
      this.error.set("Could not delete the message.");
    }
  }

  /** The addresses on screen, each once, one per line: ready to paste into a mail program. */
  addresses(): string {
    return [...new Set(this.items().map((m) => m.email))].join("\n");
  }
}
