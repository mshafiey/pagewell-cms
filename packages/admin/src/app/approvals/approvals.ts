import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { ApprovalItem } from "@pagewell/schemas";
import { listApps } from "../apps/apps.api";
import { Api, ApiError, errorMessage } from "../core/api";
import { postFieldsApps } from "../posts/post-fields.api";
import { ApprovalChanges } from "./approval-changes";
import { approveRequest, canAnswer, listApprovals, sendBackRequest } from "./approvals.api";
import { PagePreview } from "./page-preview";

const KIND: Record<ApprovalItem["type"], string> = {
  post: "Post",
  page: "Page",
  profile: "Business and voice",
  proposal: "Suggestion",
};

/** Everything that waits for this person: approve makes it live, send back returns it with a reason. */
@Component({
  selector: "pw-approvals",
  imports: [ApprovalChanges, PagePreview, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      list-style: none;
      padding: 0;
    }
    h2 {
      font-size: 1.1rem;
      margin-block: 0.2rem;
    }
  `,
  template: `
    <h1>Approvals</h1>
    @if (items() === null && !error()) {
      <p class="muted">Loading…</p>
    } @else if (items()?.length === 0) {
      <p class="muted">Nothing waits for you.</p>
    }
    <ul class="stack">
      @for (item of items(); track item.type + item.id) {
        <li class="card stack" [attr.aria-label]="item.title">
          <p class="muted">{{ kind[item.type] }}{{ item.byAi ? " from your AI assistant" : "" }}</p>
          <h2>{{ item.title }}</h2>
          @if (item.note) { <p>“{{ item.note }}”</p> }
          @if (item.type === "post") { <p><a [routerLink]="['/posts', item.id]">Open the post</a></p> }
          @if (item.type === "post" && postFields()) { <p><a [routerLink]="['/posts', item.id, 'fields']">Fields from apps</a></p> }
          @if (canAnswer(item)) {
            <pw-approval-changes #changes [item]="item" />
            @if (item.type === "page" && item.id && changes.version(); as version) {
              <pw-page-preview [id]="item.id" [version]="version" />
            }
            <label class="field">Reason, if you send it back
              <input name="note" (input)="notes.set(item.id, value($event))" />
            </label>
            <div class="row">
              @if (changes.version(); as version) {
                <button type="button" [disabled]="busy()" (click)="approve(item, version)">Approve</button>
              }
              <button type="button" class="secondary" [disabled]="busy()" (click)="sendBack(item)">Send back</button>
            </div>
          } @else {
            <p><a routerLink="/business">Open Business and voice to answer</a></p>
          }
        </li>
      }
    </ul>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class Approvals {
  private readonly api = inject(Api);
  protected readonly kind = KIND;
  protected readonly canAnswer = canAnswer;
  protected readonly items = signal<ApprovalItem[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly notes = new Map<string | null, string>();
  /** Some app that is on adds fields to posts: each post links to its form. */
  protected readonly postFields = signal(false);

  constructor() {
    void this.load();
    void listApps(this.api).then(
      (apps) => this.postFields.set(postFieldsApps(apps).length > 0),
      () => this.postFields.set(false),
    );
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected approve(item: ApprovalItem, version: string): Promise<void> {
    return this.answer(item, approveRequest(item, version), `Approved: ${item.title}`);
  }

  protected sendBack(item: ApprovalItem): Promise<void> {
    const note = this.notes.get(item.id)?.trim() ?? "";
    if (!note) {
      this.error.set("Write the reason first, so the sender knows what to change.");
      return Promise.resolve();
    }
    return this.answer(item, sendBackRequest(item, note), `Sent back: ${item.title}`);
  }

  private async answer(item: ApprovalItem, request: { path: string; body: unknown }, done: string) {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await this.api.post(request.path, request.body);
      this.items.update((all) => all?.filter((i) => i !== item) ?? null);
      this.notice.set(done);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not save your answer."));
      // Changed or answered meanwhile: show how it waits now.
      if (err instanceof ApiError && err.status === 409) await this.reload();
    } finally {
      this.busy.set(false);
    }
  }

  /** New cards, so what changed must be read again before Approve. */
  private reload(): Promise<void> {
    this.items.set(null);
    this.notes.clear();
    return this.load();
  }

  private async load(): Promise<void> {
    try {
      this.items.set((await listApprovals(this.api)).items);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load what waits for you."));
    }
  }
}
