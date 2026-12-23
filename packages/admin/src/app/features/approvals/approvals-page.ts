import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { ApprovalItem } from "@pagewell/schemas";
import { shortDate } from "../../shared/short-date";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { EmptyState } from "../../shared/ui/empty-state";
import { Explainer } from "../../shared/ui/explainer";
import { Icon, type IconName } from "../../shared/ui/icon";
import { PageHeader } from "../../shared/ui/page-header";
import { Tile, type Tint } from "../../shared/ui/tile";
import { ApprovalsStore, isLiveChange, liveChangeLabel } from "./approvals.store";
import { ProposalCard } from "./proposal-card";
import { itemKey } from "./review.store";

type Draft = Exclude<ApprovalItem["type"], "proposal">;
const LOOK: Record<Draft, { label: string; icon: IconName; tint: Tint }> = {
  post: { label: "Post", icon: "file", tint: "blue" },
  page: { label: "Page", icon: "layout", tint: "green" },
  profile: { label: "Business and voice", icon: "building", tint: "violet" },
};

const APPROVE_FAILED =
  "That did not work. It may have changed just now: look again. Or a category or tag with this web address exists already: send it back with a note.";
const BACK_FAILED = "That did not work. Load the page again and try once more.";

const LIVE_CHANGE = { icon: "pen", tint: "blue" } as const;

/** 19.4: the approvals inbox. One list, newest first; each row opens the item where it is approved. */
@Component({
  selector: "pw-approvals-page",
  host: { class: "pw-kit block" },
  imports: [Button, Card, EmptyState, Explainer, Icon, PageHeader, ProposalCard, RouterLink, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Approvals" description="Everything that waits for your OK, newest first." />
    <pw-explainer id="approvals">
      <p>Your AI and your team write drafts. Nothing goes live until a person says yes.</p>
      <p>This list shows every draft that was sent to you to check: posts, pages and changes to Business and voice.</p>
      <p>Open one to see what changed, then approve it or send it back with a reason. Visitors see nothing before that.</p>
      <p>Your AI can also suggest categories, tags and menu changes. Nothing changes on your site until you approve.</p>
    </pw-explainer>
    @if (store.failed()) { <p role="alert" class="text-sm text-danger">Could not load the list. Only people who can publish see it.</p> }
    @if (store.list(); as list) {
      @if (list.items.length === 0) {
        <pw-empty-state title="Nothing waits for you" icon="sparkle" tint="green" description="When your AI or a teammate sends a draft for review, it shows up here." />
      } @else {
        @if (hasDrafts()) {
          <p class="mb-3">
            <a pwButton routerLink="/approvals/review" data-testid="review-all">Review them one by one</a>
          </p>
        }
        @if (failure()) { <p role="alert" class="mb-3 text-sm text-danger">{{ failure() }}</p> }
        <ul class="grid gap-3" data-testid="approvals-list">
          @for (item of list.items; track item.id ?? item.type) {
            <li>
              @if (item.type === "proposal" && !liveChange(item)) {
                <pw-proposal-card [item]="item" [busy]="busyFor(item)" (approve)="approve(item)" (sendBack)="sendBack(item, $event)" />
              } @else {
              <a pwPanel routerLink="/approvals/review" [queryParams]="{ item: key(item) }" class="pw-press flex min-h-11 items-start gap-3 hover:bg-muted">
                <pw-tile [tint]="lookOf(item).tint" size="sm"><pw-icon [name]="lookOf(item).icon" class="size-4" /></pw-tile>
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium" dir="auto">{{ item.title || "No title" }}</span>
                  @if (item.note) { <span class="block whitespace-pre-line text-sm" dir="auto">“{{ item.note }}”</span> }
                  <span class="text-xs text-fg-muted">{{ lookOf(item).label }} · sent {{ when(item.at) }}</span>
                </span>
                <span class="text-sm font-semibold text-primary">Check →</span>
              </a>
              }
            </li>
          }
        </ul>
        @if (list.more) { <p class="mt-3 text-sm text-fg-muted">There are more. Approve some and the next ones show up.</p> }
      }
    }
  `,
})
export class ApprovalsPage {
  protected readonly store = inject(ApprovalsStore);
  protected readonly liveChange = isLiveChange;
  protected readonly lookOf = (item: ApprovalItem) =>
    item.type === "proposal" ? { ...LIVE_CHANGE, label: liveChangeLabel(item) } : LOOK[item.type];
  protected readonly key = itemKey;
  protected readonly when = shortDate;
  protected readonly hasDrafts = computed(() =>
    this.store.list()?.items.some((i) => i.type !== "proposal" || isLiveChange(i)),
  );
  /** The proposal card whose button runs now. */
  protected readonly busy = signal<{ id: string | null; action: "approve" | "back" } | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly busyFor = (item: ApprovalItem) => {
    const busy = this.busy();
    return busy?.id === item.id ? busy.action : null;
  };

  protected approve(item: ApprovalItem): Promise<void> {
    return this.act(item, "approve", (id) => this.store.approveProposal(id, item.at), APPROVE_FAILED);
  }

  protected sendBack(item: ApprovalItem, note: string): Promise<void> {
    return this.act(item, "back", (id) => this.store.sendBackProposal(id, note), BACK_FAILED);
  }

  private async act(
    item: ApprovalItem,
    action: "approve" | "back",
    run: (id: string) => Promise<void>,
    failed: string,
  ): Promise<void> {
    if (!item.id || this.busy()) return;
    this.busy.set({ id: item.id, action });
    this.failure.set(null);
    try {
      await run(item.id);
    } catch {
      this.failure.set(failed);
      await this.store.load();
    } finally {
      this.busy.set(null);
    }
  }

  constructor() {
    void this.store.load();
  }
}
