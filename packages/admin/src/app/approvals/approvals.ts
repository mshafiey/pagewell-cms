import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { ApprovalItem } from "@pagewell/schemas";
import { listApps } from "../apps/apps.api";
import { Api, ApiError, errorMessage } from "../core/api";
import { HomeNote } from "../pages/home-note";
import { type HomePage, makeHomePage, readHomePage } from "../pages/pages.api";
import { postFieldsApps } from "../posts/post-fields.api";
import { EmptyState } from "../shared/empty-state";
import { ApprovalChanges } from "./approval-changes";
import { approveRequest, canAnswer, listApprovals, sendBackRequest } from "./approvals.api";
import { PagePreview } from "./page-preview";
import { Waiting } from "./waiting";

const KIND: Record<ApprovalItem["type"], string> = {
  post: "Post",
  page: "Page",
  profile: "Business and voice",
  proposal: "Suggestion",
};

/** Everything that waits for this person: approve makes it live, send back returns it with a reason. */
@Component({
  selector: "pw-approvals",
  imports: [ApprovalChanges, EmptyState, HomeNote, PagePreview, RouterLink],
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
      <pw-empty-state icon="check" tint="green" title="Nothing waits for you." hint="What your AI assistant or your team sends for approval shows up here." />
    }
    <ul class="stack">
      @for (item of items(); track item.type + item.id) {
        <li class="card stack" [attr.aria-label]="item.title">
          <p class="row"><span class="badge">{{ kind[item.type] }}</span>@if (item.byAi) { <span class="badge ai">from your AI assistant</span> }</p>
          <h2>{{ item.title }}</h2>
          @if (item.note) { <p>“{{ item.note }}”</p> }
          @if (item.type === "post") { <p><a [routerLink]="['/posts', item.id]">Open the post</a></p> }
          @if (item.type === "post" && postFields()) { <p><a [routerLink]="['/posts', item.id, 'fields']">Fields from apps</a></p> }
          @if (canAnswer(item)) {
            <pw-approval-changes #changes [item]="item" />
            @if (item.type === "page" && item.id && changes.version(); as version) {
              <pw-page-preview [id]="item.id" [version]="version" />
            }
            @if (item.makeHome) {
              <label class="field"><input type="checkbox" checked (change)="chooseHome(item, $any($event.target).checked)" /> Make this the home page</label>
              <pw-home-note [home]="home()" />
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
  private readonly waiting = inject(Waiting);
  protected readonly kind = KIND;
  protected readonly canAnswer = canAnswer;
  protected readonly items = signal<ApprovalItem[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly notes = new Map<string | null, string>();
  /** The pages asked to become the home page that this person unticked. */
  private readonly notHome = new Set<string | null>();
  protected readonly home = signal<HomePage | null | undefined>(undefined);
  /** Some app that is on adds fields to posts: each post links to its form. */
  protected readonly postFields = signal(false);

  constructor() {
    void this.load();
    // The menu and the home screen show the same items.
    effect(() => {
      const items = this.items();
      if (items) untracked(() => this.waiting.set(items));
    });
    void listApps(this.api).then(
      (apps) => this.postFields.set(postFieldsApps(apps).length > 0),
      () => this.postFields.set(false),
    );
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected chooseHome(item: ApprovalItem, on: boolean): void {
    if (on) this.notHome.delete(item.id);
    else this.notHome.add(item.id);
  }

  protected approve(item: ApprovalItem, version: string): Promise<void> {
    const makeHome = item.makeHome === true && !this.notHome.has(item.id);
    return this.answer(item, approveRequest(item, version), `Approved: ${item.title}`, makeHome);
  }

  protected sendBack(item: ApprovalItem): Promise<void> {
    const note = this.notes.get(item.id)?.trim() ?? "";
    if (!note) {
      this.error.set("Write the reason first, so the sender knows what to change.");
      return Promise.resolve();
    }
    return this.answer(item, sendBackRequest(item, note), `Sent back: ${item.title}`);
  }

  private async answer(
    item: ApprovalItem,
    request: { path: string; body: unknown },
    done: string,
    makeHome = false,
  ) {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await this.api.post(request.path, request.body);
      this.items.update((all) => all?.filter((i) => i !== item) ?? null);
      const isHome = makeHome && (await this.makeHome(item));
      this.notice.set(isHome ? `${done}. It is the home page now.` : done);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not save your answer."));
      // Changed or answered meanwhile: show how it waits now.
      if (err instanceof ApiError && err.status === 409) await this.reload();
    } finally {
      this.busy.set(false);
    }
  }

  /** Only a live page can be the home page, so this follows the approval, which stays when this fails. */
  private async makeHome(item: ApprovalItem): Promise<boolean> {
    try {
      await makeHomePage(this.api, item.id ?? "");
      this.home.set({ title: item.title });
      return true;
    } catch {
      this.error.set("The page is live, but it is not the home page yet. Open it under Pages to choose it.");
      return false;
    }
  }

  /** New cards, so what changed must be read again before Approve. */
  private reload(): Promise<void> {
    this.items.set(null);
    this.notes.clear();
    this.notHome.clear();
    return this.load();
  }

  private async load(): Promise<void> {
    try {
      const { items } = await listApprovals(this.api);
      this.items.set(items);
      if (items.some((item) => item.makeHome)) this.loadHome();
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load what waits for you."));
    }
  }

  /** Without its title the note still says what happens to the present home page. */
  private loadHome(): void {
    readHomePage(this.api).then(
      (home) => this.home.set(home),
      () => this.home.set(undefined),
    );
  }
}
