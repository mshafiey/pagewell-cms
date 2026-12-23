import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { Message, MessageKind, MessageStatus } from "@pagewell/schemas";
import { Running } from "../../shared/running";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { EmptyState } from "../../shared/ui/empty-state";
import { Explainer } from "../../shared/ui/explainer";
import { Control } from "../../shared/ui/form-field";
import { PageHeader } from "../../shared/ui/page-header";
import { Segmented } from "../../shared/ui/segmented";
import { ToastService } from "../../shared/ui/toast";
import { MessagesStore } from "./messages.store";

const KINDS = [
  { id: "contact", label: "Messages" },
  { id: "newsletter", label: "Newsletter sign-ups" },
];
const STATUSES = [
  { id: "new", label: "New" },
  { id: "done", label: "Done" },
];
export const NO_SENDING_NOTE =
  "Pagewell does not send newsletters; copy the addresses into your mail program.";

@Component({
  selector: "pw-messages-page",
  host: { class: "pw-kit block" },
  imports: [Button, Card, Control, EmptyState, Explainer, FormsModule, PageHeader, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Messages" description="What visitors sent from the forms on your website." />
    <pw-explainer id="messages">
      <p>When a visitor fills in the contact form on your website, the message lands here. Answer by email, then mark it done.</p>
      <p>People who sign up in a newsletter box are under "Newsletter sign-ups".</p>
    </pw-explainer>
    <div class="mb-3 grid gap-3">
      <pw-segmented label="Kind" [options]="kinds" [selected]="kind()" (selectedChange)="setKind($event)" />
      <pw-segmented label="Show" [options]="statuses" [selected]="status()" (selectedChange)="setStatus($event)" />
      <input pwInput type="search" dir="auto" aria-label="Search messages" placeholder="Search names, addresses and words"
        [ngModel]="q()" (ngModelChange)="search($event)" />
    </div>
    @if (kind() === "newsletter") {
      <div pwPanel class="mb-3 grid gap-2 text-sm">
        <p>{{ note }}</p>
        <button pwButton size="sm" variant="secondary" class="justify-self-start" [disabled]="store.items().length === 0" (click)="copy()">Copy addresses</button>
      </div>
    }
    @if (store.error(); as err) { <p role="alert" class="mb-3 text-danger">{{ err }}</p> }
    @if (store.items().length === 0 && !store.loading()) {
      <pw-empty-state [title]="emptyTitle()" icon="mail" tint="cyan" [description]="emptyText()" />
    } @else {
      <ul class="grid gap-3" aria-label="Messages">
        @for (m of store.items(); track m.id) {
          <li pwPanel class="grid gap-2">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
              @if (m.name) { <strong dir="auto" class="text-fg">{{ m.name }}</strong> }
              <a dir="ltr" class="text-primary underline" [href]="'mailto:' + m.email">{{ m.email }}</a>
              <span dir="ltr">{{ when(m) }}</span>
            </div>
            @if (m.message) { <p dir="auto" class="whitespace-pre-line break-words">{{ m.message }}</p> }
            <div class="flex flex-wrap gap-2">
              <button pwButton size="sm" variant="secondary" (click)="store.setStatus(m.id, status() === 'new' ? 'done' : 'new')">
                {{ status() === "new" ? "Mark done" : "Move back to new" }}
              </button>
              <button pwButton size="sm" variant="danger" [busy]="running.is(m.id)" (click)="remove(m)">Delete</button>
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class MessagesPage {
  protected readonly store = inject(MessagesStore);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly kinds = KINDS;
  protected readonly statuses = STATUSES;
  protected readonly note = NO_SENDING_NOTE;
  protected readonly kind = signal<MessageKind>("contact");
  protected readonly status = signal<MessageStatus>("new");
  protected readonly q = signal("");
  protected readonly running = new Running();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.reload();
  }

  protected setKind(id: string): void {
    this.kind.set(id === "newsletter" ? "newsletter" : "contact");
    this.reload();
  }

  protected setStatus(id: string): void {
    this.status.set(id === "done" ? "done" : "new");
    this.reload();
  }

  /** Searches a moment after the last key, not on every key. */
  protected search(q: string): void {
    this.q.set(q);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.reload(), 300);
  }

  protected emptyTitle(): string {
    if (this.q().trim()) return "Nothing found";
    return this.kind() === "newsletter" ? "No sign-ups here" : "No messages here";
  }

  protected emptyText(): string {
    if (this.q().trim()) return "Try another word, or look under New or Done.";
    return this.kind() === "newsletter"
      ? "Addresses from the newsletter box on your website show up in this list."
      : "Messages from the contact form on your website show up in this list.";
  }

  protected when(m: Message): string {
    return m.createdAt.slice(0, 16).replace("T", " ");
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.store.addresses());
      this.toast.show("Addresses copied.", "success");
    } catch {
      this.toast.show("Could not copy. Select the addresses in the list and copy them by hand.", "danger");
    }
  }

  protected async remove(m: Message): Promise<void> {
    const ok = await this.confirm.ask({
      title: m.kind === "newsletter" ? "Delete sign-up" : "Delete message",
      message: `Delete this ${m.kind === "newsletter" ? "sign-up" : "message"} for good?`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) await this.running.run(m.id, () => this.store.remove(m.id));
  }

  private reload(): void {
    void this.store.load({ kind: this.kind(), status: this.status(), q: this.q() });
  }
}
