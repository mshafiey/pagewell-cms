import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from "@angular/core";
import type { InboxEntry, PluginInbox } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { inboxLinks, inboxPhotoUrl, listApps, listInbox, makeInboxPost, setInboxStatus } from "./apps.api";
import { entryRows, entryTitle, statusLabel } from "./inbox-view";

/** A form inbox of an app (ADR 0050): entries by status, one opened with its fields, its status and "make a post draft". */
@Component({
  selector: "pw-inbox",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .tabs, .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-block-end: 1rem;
    }
    .tabs button[aria-pressed="true"] {
      font-weight: 700;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th, td {
      text-align: start;
      padding-block: 0.5rem;
      padding-inline-end: 1rem;
      border-block-end: 1px solid var(--border);
    }
    button.link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--primary);
      font-weight: 400;
      text-align: start;
      text-decoration: underline;
    }
    dt {
      font-weight: 700;
    }
    .photos {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-block-end: 0.5rem;
    }
    .photos img {
      max-inline-size: 12rem;
      max-block-size: 12rem;
      border: 1px solid var(--border);
    }
    dd {
      margin-inline-start: 0;
      margin-block-end: 0.75rem;
      white-space: pre-line;
    }
  `,
  template: `
    <h1>{{ inbox()?.label ?? "Inbox" }}</h1>
    @if (error()) {
      <p role="alert" class="error">{{ error() }}</p>
    }
    @if (inbox(); as box) {
      <div class="tabs" role="group" aria-label="Show">
        @for (s of box.statuses; track s) {
          <button type="button" class="secondary" [attr.aria-pressed]="shown() === s" (click)="show(s)">
            {{ label(s) }}
          </button>
        }
      </div>
      @if (open(); as entry) {
        <section class="card" aria-label="Entry">
          <p class="muted">Received {{ entry.createdAt }} · {{ label(entry.status) }}</p>
          <dl>
            @for (row of rows(entry); track row.label) {
              <dt>{{ row.label }}</dt>
              <dd>{{ row.value }}</dd>
            }
          </dl>
          @if (entry.photos?.length) {
            <div class="photos" role="group" aria-label="Photos sent with this entry">
              @for (name of entry.photos; track name) {
                <a [href]="photoUrl(name)" target="_blank" rel="noopener noreferrer">
                  <img [src]="photoUrl(name)" alt="A photo sent with this entry" loading="lazy" />
                </a>
              }
            </div>
            <p class="muted">These photos are private: only people who may see them get them.</p>
          }
          <div class="actions">
            @for (s of box.statuses; track s) {
              @if (s !== entry.status) {
                <button type="button" class="secondary" [disabled]="busy()" (click)="setStatus(entry, s)">
                  Mark as {{ label(s) }}
                </button>
              }
            }
            @if (box.post && !entry.postId) {
              <button type="button" [disabled]="busy()" (click)="makePost(entry)">Make a post draft</button>
            }
            <button type="button" class="secondary" (click)="openId.set(null)">Close</button>
          </div>
          @if (entry.postId) {
            <p>A post draft was made from this entry. Find it under Posts with the drafts.</p>
          }
        </section>
      }
      @if (list().length > 0) {
        <table class="card">
          <thead><tr><th>Entry</th><th>Received</th></tr></thead>
          <tbody>
            @for (entry of list(); track entry.id) {
              <tr>
                <td><button type="button" class="link" (click)="openId.set(entry.id)">{{ title(entry) }}</button></td>
                <td>{{ entry.createdAt.slice(0, 10) }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
      @if (loading()) {
        <p class="muted">Loading…</p>
      } @else if (next()) {
        <button type="button" class="secondary" (click)="load()">Show more</button>
      } @else if (list().length === 0 && !error()) {
        <p class="muted">Nothing here.</p>
      }
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class Inbox {
  private readonly api = inject(Api);
  readonly plugin = input.required<string>();
  /** The route's `:form`, the form's name. */
  readonly form = input.required<string>();
  protected readonly inbox = signal<PluginInbox | null>(null);
  /** The loaded entries of the shown status; one that got another status since stays out of the list. */
  protected readonly entries = signal<InboxEntry[]>([]);
  protected readonly shown = signal("");
  protected readonly next = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly openId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal("");
  protected readonly label = statusLabel;
  protected readonly list = computed(() => this.entries().filter((e) => e.status === this.shown()));
  protected readonly open = computed(() => this.entries().find((e) => e.id === this.openId()) ?? null);
  /** Counts the lists shown: an answer for a list no longer shown is dropped. */
  private turn = 0;

  constructor() {
    effect(() => void this.start(this.plugin(), this.form()));
  }

  protected photoUrl(name: string): string {
    return inboxPhotoUrl(this.plugin(), this.form(), name);
  }

  protected title(entry: InboxEntry): string {
    return entryTitle(this.inbox()?.fields ?? [], entry.data);
  }

  protected rows(entry: InboxEntry) {
    return entryRows(this.inbox()?.fields ?? [], entry.data);
  }

  protected setStatus(entry: InboxEntry, status: string): void {
    void this.change(() => setInboxStatus(this.api, this.plugin(), this.form(), entry.id, status));
  }

  protected makePost(entry: InboxEntry): void {
    void this.change(() => makeInboxPost(this.api, this.plugin(), this.form(), entry.id));
  }

  private async change(send: () => Promise<InboxEntry>): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    try {
      const saved = await send();
      this.entries.update((list) => list.map((e) => (e.id === saved.id ? saved : e)));
    } catch (err) {
      this.error.set(errorMessage(err, "Could not save this change."));
    } finally {
      this.busy.set(false);
    }
  }

  private async start(plugin: string, form: string): Promise<void> {
    this.inbox.set(null);
    this.error.set("");
    try {
      const links = inboxLinks(await listApps(this.api));
      // The person went on to another inbox while this answer was on its way.
      if (plugin !== this.plugin() || form !== this.form()) return;
      const box = links.find((l) => l.plugin === plugin && l.inbox.name === form)?.inbox;
      if (!box) return this.error.set("This inbox is not on this site.");
      this.inbox.set(box);
      this.show(box.statuses[0] ?? "");
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load this inbox."));
    }
  }

  /** The newest entries with this status. */
  protected show(status: string): void {
    this.turn++;
    this.shown.set(status);
    this.openId.set(null);
    this.entries.set([]);
    this.next.set(null);
    void this.load();
  }

  protected async load(): Promise<void> {
    const turn = this.turn;
    this.loading.set(true);
    this.error.set("");
    try {
      const page = await listInbox(this.api, this.plugin(), this.form(), this.shown(), this.next());
      if (turn !== this.turn) return;
      this.entries.update((old) => [...old, ...page.items]);
      this.next.set(page.nextCursor);
    } catch (err) {
      if (turn === this.turn) this.error.set(errorMessage(err, "Could not load this inbox."));
    } finally {
      if (turn === this.turn) this.loading.set(false);
    }
  }
}
