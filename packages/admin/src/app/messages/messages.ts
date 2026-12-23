import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import type { Message, MessageKind, MessageStatus } from "@pagewell/schemas";
import { statusLabel } from "../apps/inbox-view";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { EntryRows } from "../inbox/entry-rows";
import { EntryTable } from "../inbox/entry-table";
import { EmptyState } from "../shared/empty-state";
import { Tabs } from "../shared/filter-tabs";
import { mailLink, messageRows, messageTitle } from "./message-view";
import { deleteMessage, LIST_MAX, listMessages, setMessageStatus } from "./messages.api";
import { NewMessages } from "./new-messages";

const KIND: Record<MessageKind, string> = {
  contact: "Contact messages",
  newsletter: "Newsletter sign-ups",
};

/** What visitors sent with the contact form and the newsletter box: read it, mark it done, delete it. */
@Component({
  selector: "pw-messages",
  imports: [EmptyState, EntryRows, EntryTable, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      margin-block-end: 1rem;
    }
  `,
  template: `
    <h1>Messages</h1>
    <pw-tabs label="Kind" [tabs]="kinds()" [shown]="kind()" (chosen)="show($event, 'new')" />
    <pw-tabs label="Show" [tabs]="statuses" [shown]="status()" (chosen)="show(kind(), $event)" />
    @if (kind() === "newsletter") {
      <p class="muted">These people asked for your newsletter. Pagewell keeps the addresses; it sends no newsletter.</p>
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    @if (open(); as message) {
      <section class="card" aria-label="Message">
        <p class="muted">Received {{ when(message.createdAt) }} · {{ label(message.status) }}</p>
        <pw-entry-rows [rows]="rows(message)" />
        <div class="row">
          <a [href]="mailLink(message.email)">Write an email back</a>
          <button type="button" class="secondary" [disabled]="busy()" (click)="mark(message)">Mark as {{ label(other(message)) }}</button>
          <button type="button" class="secondary" [disabled]="busy()" (click)="remove(message)">Delete for good</button>
          <button type="button" class="secondary" (click)="openId.set(null)">Close</button>
        </div>
      </section>
    }
    @if (messages() === null) {
      @if (!error()) { <p class="muted">Loading…</p> }
    } @else if (lines().length) {
      <pw-entry-table heading="From" [lines]="lines()" (opened)="openId.set($event)" />
      @if (full()) { <p class="muted">This list shows the newest {{ max }} at most. Older ones follow when you mark or delete some of these.</p> }
    } @else {
      <pw-empty-state icon="mail" title="Nothing here." />
    }
  `,
})
export class Messages {
  private readonly api = inject(Api);
  private readonly fresh = inject(NewMessages);
  protected readonly max = LIST_MAX;
  protected readonly statuses = (["new", "done"] as const).map((id) => ({ id, label: statusLabel(id) }));
  protected readonly kinds = computed(() =>
    (["contact", "newsletter"] as const).map((id) => {
      const count = this.fresh.counts()[id];
      return { id, label: count ? `${KIND[id]} (${count} new)` : KIND[id] };
    }),
  );
  protected readonly kind = signal<MessageKind>("contact");
  protected readonly status = signal<MessageStatus>("new");
  /** The loaded messages; one that got the other status since stays out of the list. */
  protected readonly messages = signal<Message[] | null>(null);
  protected readonly lines = computed(() =>
    (this.messages() ?? [])
      .filter((m) => m.status === this.status())
      .map((m) => ({ ...m, title: messageTitle(m) })),
  );
  /** The server sent as many as it sends at most: older ones may wait. */
  protected readonly full = signal(false);
  protected readonly openId = signal<string | null>(null);
  protected readonly open = computed(() => this.messages()?.find((m) => m.id === this.openId()) ?? null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly label = statusLabel;
  protected readonly rows = (m: Message) => messageRows(m, localeName(m.locale));
  protected readonly mailLink = mailLink;
  protected readonly when = (iso: string) => new Date(iso).toLocaleString(document.documentElement.lang);
  protected readonly other = (m: Message): MessageStatus => (m.status === "new" ? "done" : "new");
  /** Counts the lists shown: an answer for a list no longer shown is dropped. */
  private turn = 0;

  constructor() {
    void this.show("contact", "new");
  }

  protected async show(kind: MessageKind, status: MessageStatus): Promise<void> {
    this.turn++;
    this.kind.set(kind);
    this.status.set(status);
    this.messages.set(null);
    this.full.set(false);
    this.openId.set(null);
    this.notice.set("");
    this.error.set("");
    this.count();
    await this.load();
  }

  /** Reads the shown list. `keep`: a message that left it, still open on the screen. */
  private async load(keep?: Message): Promise<void> {
    const turn = this.turn;
    try {
      const messages = await listMessages(this.api, this.kind(), this.status());
      if (turn !== this.turn) return;
      this.full.set(messages.length >= LIST_MAX);
      this.messages.set([...messages, ...(keep && !messages.some((m) => m.id === keep.id) ? [keep] : [])]);
    } catch (err) {
      if (turn === this.turn) this.error.set(errorMessage(err, "Could not load the messages."));
    }
  }

  protected mark(message: Message): Promise<void> {
    const status = this.other(message);
    return this.change(async () => {
      await setMessageStatus(this.api, message.id, status);
      const marked = { ...message, status };
      this.messages.update((all) => all?.map((m) => (m.id === message.id ? marked : m)) ?? null);
      if (this.full()) await this.load(marked);
    }, "Could not save this change.");
  }

  protected async remove(message: Message): Promise<void> {
    if (!confirm(`Delete what ${messageTitle(message)} sent for good? Nobody can bring it back.`)) return;
    await this.change(async () => {
      await deleteMessage(this.api, message.id);
      this.messages.update((all) => all?.filter((m) => m.id !== message.id) ?? null);
      this.notice.set("Deleted for good.");
      if (this.full()) await this.load();
    }, "Could not delete the message.");
  }

  private async change(send: () => Promise<void>, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await send();
      this.count();
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }

  /** The screen works without the numbers if they cannot load. */
  private count(): void {
    this.fresh.load().catch(() => {});
  }
}
