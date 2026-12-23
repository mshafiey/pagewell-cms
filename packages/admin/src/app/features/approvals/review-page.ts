import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import type { ApprovalItem } from "@pagewell/schemas";
import { liveSiteUrl } from "../../shared/live-site";
import { Running } from "../../shared/running";
import { shortDate } from "../../shared/short-date";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { Checkbox } from "../../shared/ui/checkbox";
import { EmptyState } from "../../shared/ui/empty-state";
import { Control, FormField } from "../../shared/ui/form-field";
import { PageHeader } from "../../shared/ui/page-header";
import { ToastService } from "../../shared/ui/toast";
import { approvalLink, liveChangeLabel } from "./approvals.store";
import { PagePreview } from "./page-preview";
import { ReviewStore } from "./review.store";

// The only proposals on this screen are changes to a live post or page (24.16, 24.17): `kindOf` names them.
const KIND = { post: "Post", page: "Page", profile: "Business and voice" } as const;
/** 24.16: a proposed change whose live post a person changed since. */
export const OLD_CHANGE =
  "This was changed after your AI suggested this, so it cannot be approved. Send it back: your AI reads it again and suggests the change again.";
/** 27.1 (#399): the end screen when menu, tag or category proposals still wait on their own cards. */
export const MORE_WAIT = "More things wait for you under All approvals.";
export const LIVE_HINT = "What is on your site stays as it is until you approve.";

/** 24.11: under the "Make this the home page" tick. */
export const HOME_HINT =
  "Your AI asked for this. Visitors then see this page first. Take the tick away to publish it as a normal page.";
/** 24.11: under the note box. */
export const BACK_HINT =
  "Send it back with your note. Nothing is published. In your next chat your AI reads the note, makes the change and sends it to you again.";
const HOME_FAILED =
  "It is published, but it could not be made the home page. Open the page and turn on “Home page” under Page.";

/** 19.5: review one waiting item, then the next: what changed, then Approve, Send back or Skip. */
@Component({
  selector: "pw-review-page",
  imports: [
    Badge,
    Button,
    Card,
    Checkbox,
    Control,
    EmptyState,
    FormField,
    PageHeader,
    PagePreview,
    RouterLink,
  ],
  host: { class: "pw-kit block" },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Review" [description]="progress()">
      <a routerLink="/approvals" class="text-sm font-semibold text-primary hover:underline">All approvals</a>
    </pw-page-header>
    @if (store.error(); as err) { <p role="alert" class="mb-3 text-sm text-danger">{{ err }}</p> }
    @if (store.current(); as item) {
      <section pwPanel class="flex flex-col gap-4" data-testid="review-item">
        <div>
          <h2 class="text-lg font-semibold" dir="auto">{{ item.title || "No title" }}</h2>
          <p class="text-sm text-fg-muted">
            {{ kindOf(item) }}. {{ item.byAi ? "Sent by your AI" : "Sent" }}, {{ when(item.at) }}.
            @if (store.isNew()) { <pw-badge tone="info">New</pw-badge> }
          </p>
          @if (store.changedAt(); as changedAt) {
            <p class="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-sm font-medium text-warning-soft-fg" data-testid="changed-after">Changed after it was sent, {{ when(changedAt) }}. You see the changed version.</p>
          }
        </div>
        @if (item.type === "proposal") { <p class="text-sm text-fg-muted">{{ liveHint }}</p> }
        @if (store.old()) { <p role="status" class="rounded-lg bg-warning-soft px-3 py-2 text-sm font-medium text-warning-soft-fg" data-testid="old-change">{{ oldChange }}</p> }
        @if (item.note) {
          <div class="rounded-lg bg-subtle p-3 text-sm" data-testid="review-note">
            <strong class="block">{{ item.byAi ? "Your AI says" : "Note from the sender" }}</strong>
            <p class="whitespace-pre-line" dir="auto">{{ item.note }}</p>
          </div>
        }
        <div class="flex flex-col gap-2">
          <h3 class="text-sm font-semibold">What is new</h3>
          <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
            <a [href]="siteUrl" target="_blank" rel="noopener" class="text-primary hover:underline">See your site now</a>
            @if (item.type !== "proposal") {
              <a [routerLink]="link(item)" class="text-primary hover:underline">See it after</a>
            }
          </div>
        </div>
        @if (store.languages(); as languages) {
          @for (lang of languages; track lang.locale) {
            <div class="flex flex-col gap-3" [attr.data-locale]="lang.locale">
              <h3 class="text-sm font-semibold uppercase text-fg-muted">{{ lang.locale }}</h3>
              @for (change of lang.changes; track $index) {
                <div class="rounded-lg bg-muted p-3 text-sm">
                  <p class="mb-1 flex items-center gap-2 font-semibold">
                    {{ change.label }}
                    <pw-badge [tone]="change.kind === 'removed' ? 'danger' : change.kind === 'new' ? 'success' : 'warning'">{{ change.kind }}</pw-badge>
                  </p>
                  @if (change.before.length) {
                    <p class="whitespace-pre-line text-fg-muted line-through" dir="auto">{{ change.before.join("\\n") }}</p>
                  }
                  @if (change.after.length) { <p class="whitespace-pre-line" dir="auto">{{ change.after.join("\\n") }}</p> }
                </div>
              }
            </div>
          } @empty {
            @if (store.canAnswer() && !store.other().length) { <p class="text-sm text-fg-muted">Nothing changed against the live version.</p> }
          }
          @if (store.other().length) {
            <p class="rounded-lg bg-muted p-3 text-sm" data-testid="review-other">
              Also changed: {{ store.other().join(", ") }}. Open it in the editor to see these.
            </p>
          }
        } @else {
          <p class="text-sm text-fg-muted">Loading what changed…</p>
        }
        @if (item.type === "page" && item.id && store.version(); as version) {
          <pw-page-preview [id]="item.id!" [version]="version" />
        }
        @if (item.makeHome) {
          <div class="rounded-lg bg-subtle p-3" data-testid="make-home">
            <pw-checkbox [(checked)]="makeHome"><span class="font-medium">Make this the home page</span></pw-checkbox>
            <p class="mt-1 text-sm text-fg-muted">{{ homeHint }}</p>
          </div>
        }
        <pw-form-field label="Something to change? Tell your AI" [hint]="backHint">
          <textarea pwTextarea dir="auto" rows="3" maxlength="1000" [value]="reason()" (input)="reason.set(value($event))"></textarea>
        </pw-form-field>
        <div class="flex flex-wrap gap-2">
          <button pwButton type="button" [disabled]="(!store.canAnswer() && !running.is('approve')) || store.old()" [busy]="running.is('approve')" (click)="approve()">{{ item.type === "profile" ? "Approve" : "Approve and publish" }}</button>
          <button pwButton variant="secondary" type="button" [disabled]="!running.is('back') && (!store.canAnswer() || !reason().trim())" [busy]="running.is('back')" (click)="sendBack()">Send back with my note</button>
          <button pwButton variant="ghost" type="button" [disabled]="!store.ready() && !running.is('skip')" [busy]="running.is('skip')" (click)="running.run('skip', skip)">Skip</button>
        </div>
      </section>
    } @else if (started()) {
      <pw-empty-state title="All done" icon="sparkle" tint="green" [description]="summary()" />
      @if (store.leftOut()) {
        <p class="mt-3"><a routerLink="/approvals" data-testid="more-wait" class="text-sm font-semibold text-primary hover:underline">Open All approvals</a></p>
      } @else {
        <p class="mt-3"><a routerLink="/" class="text-sm font-semibold text-primary hover:underline">Back to your site</a></p>
      }
    }
  `,
})
export class ReviewPage {
  protected readonly store = inject(ReviewStore);
  private readonly toast = inject(ToastService);
  protected readonly kindOf = (item: ApprovalItem) =>
    item.type === "proposal" ? liveChangeLabel(item) : KIND[item.type];
  protected readonly link = approvalLink;
  protected readonly when = shortDate;
  protected readonly reason = signal("");
  protected readonly started = signal(false);
  protected readonly running = new Running();
  protected readonly homeHint = HOME_HINT;
  protected readonly oldChange = OLD_CHANGE;
  protected readonly liveHint = LIVE_HINT;
  protected readonly backHint = BACK_HINT;
  protected readonly siteUrl = liveSiteUrl();
  /** The tick: on when the sender asked for it; the owner decides. */
  protected readonly makeHome = signal(false);
  protected readonly skip = () => this.store.skip();

  protected readonly progress = computed(() => {
    const total = this.store.queue().length;
    return this.store.current() ? `${this.store.index() + 1} of ${total} waiting for your OK` : "";
  });
  protected readonly summary = computed(() => {
    const n = this.store.approved();
    if (this.store.leftOut()) return n ? `You approved ${n}. ${MORE_WAIT}` : MORE_WAIT;
    return n ? `You approved ${n}. Nothing else waits for you.` : "Nothing else waits for you.";
  });

  constructor() {
    effect(() => this.makeHome.set(this.store.current()?.makeHome === true));
    const key = inject(ActivatedRoute).snapshot.queryParamMap.get("item");
    void this.store.start(key).finally(() => this.started.set(true));
  }

  protected value(e: Event): string {
    return (e.target as HTMLTextAreaElement).value;
  }

  protected async approve(): Promise<void> {
    await this.running.run("approve", () => this.store.approve(this.makeHome()));
    if (this.store.homeFailed()) this.toast.show(HOME_FAILED, "danger");
  }

  protected async sendBack(): Promise<void> {
    await this.running.run("back", () => this.store.sendBack(this.reason().trim()));
    // On an error the reason stays, so it is not typed twice.
    if (!this.store.error()) this.reason.set("");
  }
}
