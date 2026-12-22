import { computed, Injectable, inject, signal } from "@angular/core";
import type { NewMessageCounts } from "@pagewell/schemas";
import { Api } from "../core/api";
import { countNewMessages } from "./messages.api";

/** How many messages are new, shared by the menu and the Messages screen, so a change shows in both at once. */
@Injectable({ providedIn: "root" })
export class NewMessages {
  private readonly api = inject(Api);
  readonly counts = signal<NewMessageCounts>({ contact: 0, newsletter: 0 });
  readonly total = computed(() => this.counts().contact + this.counts().newsletter);

  async load(): Promise<void> {
    this.counts.set(await countNewMessages(this.api));
  }
}
