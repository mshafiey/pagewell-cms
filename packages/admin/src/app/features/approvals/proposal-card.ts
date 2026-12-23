import { ChangeDetectionStrategy, Component, computed, input, output, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { ApprovalItem, MenuItem, ProposalKind } from "@pagewell/schemas";
import { LOCALE_LABELS } from "../../shared/content";
import { liveSiteUrl } from "../../shared/live-site";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { Control, FormField } from "../../shared/ui/form-field";
import { Icon, type IconName } from "../../shared/ui/icon";
import { Tile, type Tint } from "../../shared/ui/tile";
import { LIVE_CHANGE_LABEL } from "./approvals.store";

const LOOK: Record<ProposalKind, { label: string; icon: IconName; tint: Tint; after: string }> = {
  category: { label: "New category", icon: "grid", tint: "violet", after: "/taxonomy" },
  tag: { label: "New tag", icon: "tag", tint: "blue", after: "/taxonomy" },
  menu: { label: "Menu change", icon: "menu", tint: "blue", after: "/edit" },
  // Not shown as cards: a change to a live post or page is checked on the review screen (24.16, 24.17).
  post_change: { label: LIVE_CHANGE_LABEL.post_change, icon: "pen", tint: "blue", after: "/posts" },
  page_change: { label: LIVE_CHANGE_LABEL.page_change, icon: "pen", tint: "blue", after: "/edit" },
};
/** The menu places every design has; another place shows its own key. */
const MENU_NAMES: Record<string, string> = { main: "Main menu", footer: "Footer menu" };
export const PROPOSAL_BACK_HINT =
  "Nothing changes on your site. In your next chat your AI reads the note and sends a new suggestion.";
export const PROPOSAL_OLD =
  "This menu was changed after your AI suggested this, so it cannot be approved. Send it back: your AI then suggests it again from the menu as it is now.";

const TARGET = { page: "A page of your site", post: "A post of your site", category: "A category" } as const;
/** 26.1 (#385): a link to a page or post that is not published: visitors do not see it yet. */
export const NOT_LIVE_MARK = "Not live yet: shows after it is published";
type Line = { label: string; to: string; child: boolean; mark: string | null; notLive: boolean };
/**
 * A menu as flat lines (links under a link are marked). A line whose name or address is not in `other`
 * (the other side) gets the `mark`, and every line shows where it goes: the person approves the address too.
 */
function lines(items: MenuItem[], other: Set<string>, mark: string, notLive = new Set<string>()): Line[] {
  const line = (link: Pick<MenuItem, "label" | "target">, child: boolean): Line => ({
    label: link.label,
    to: link.target.kind === "url" ? link.target.href : TARGET[link.target.kind],
    child,
    mark: other.has(JSON.stringify([link.label, link.target])) ? null : mark,
    notLive: link.target.kind !== "url" && notLive.has(link.target.id),
  });
  return items.flatMap((i) => [line(i, false), ...i.children.map((c) => line(c, true))]);
}
const keys = (items: MenuItem[]) =>
  new Set(items.flatMap((i) => [i, ...i.children]).map((l) => JSON.stringify([l.label, l.target])));

/** 24.13, 24.14: one thing the AI suggests (a category, a tag, a menu change), with its own buttons (ADR 0116). */
@Component({
  selector: "pw-proposal-card",
  imports: [Button, Card, Control, FormField, Icon, RouterLink, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (item().proposal; as p) {
      <section pwPanel class="flex flex-col gap-3" data-testid="proposal-card">
        <div class="flex items-center gap-3">
          <pw-tile [tint]="look[p.kind].tint" size="sm"><pw-icon [name]="look[p.kind].icon" class="size-4" /></pw-tile>
          <div class="min-w-0">
            <span class="block text-xs font-semibold text-fg-muted">{{ look[p.kind].label }}</span>
            <strong class="block truncate" dir="auto">{{ title() }}</strong>
          </div>
        </div>
        @if (menu(); as m) {
          <p class="text-xs text-fg-muted">{{ labels[m.locale] }}</p>
          <div class="grid grid-cols-2 gap-2 text-sm" data-testid="menu-change">
            @for (side of m.sides; track side.title) {
              <div class="flex flex-col gap-1.5 rounded-lg bg-subtle px-3 py-2">
                <strong class="text-xs font-semibold text-fg-muted">{{ side.title }}</strong>
                @for (line of side.lines; track $index) {
                  <span class="flex flex-wrap items-center gap-x-1.5" [class.ps-3]="line.child" [class.font-semibold]="line.mark" dir="auto">
                    {{ line.label }}
                    @if (line.mark) { <span class="rounded-full bg-primary-soft px-2 text-xs font-semibold text-primary-soft-fg">{{ line.mark }}</span> }
                    <span class="block w-full break-all text-xs font-normal text-fg-muted" dir="ltr" data-testid="menu-link-to">{{ line.to }}</span>
                    @if (line.notLive) { <span class="block w-full text-xs font-semibold text-warning-soft-fg" data-testid="menu-link-not-live">{{ notLiveMark }}</span> }
                  </span>
                } @empty {
                  <span class="text-fg-muted">No links</span>
                }
              </div>
            }
          </div>
        } @else if (terms(); as list) {
          <dl class="grid gap-1 text-sm">
            @for (t of list; track t.locale) {
              <div class="flex justify-between gap-3 rounded-lg bg-subtle px-3 py-2">
                <dt class="text-fg-muted">{{ labels[t.locale] }}</dt>
                <dd class="text-end">
                  <span class="block font-medium" [lang]="t.locale" dir="auto">{{ t.name }}</span>
                  <span class="block text-xs text-fg-muted" dir="ltr">{{ t.slug }}</span>
                </dd>
              </div>
            }
          </dl>
        }
        @if (item().note) { <p class="text-sm" dir="auto"><strong>Your AI says:</strong> {{ item().note }}</p> }
        @if (item().old) { <p role="status" class="text-sm text-danger" data-testid="proposal-old">{{ oldText }}</p> }
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
          <a [href]="siteUrl" target="_blank" rel="noopener" class="text-primary hover:underline">See your site now</a>
          <a [routerLink]="look[p.kind].after" class="text-primary hover:underline">See it after</a>
        </div>
        @if (asking()) {
          <pw-form-field label="Something to change? Tell your AI" [hint]="backHint">
            <textarea pwTextarea dir="auto" rows="2" maxlength="1000" [value]="note()" (input)="note.set($any($event.target).value)"></textarea>
          </pw-form-field>
        }
        <div class="flex flex-wrap gap-2">
          @if (asking()) {
            <button pwButton type="button" [busy]="busy() === 'back'" [disabled]="!!busy() || !note().trim()" (click)="sendBack.emit(note().trim())">Send back with my note</button>
            <button pwButton variant="ghost" type="button" [disabled]="!!busy()" (click)="asking.set(false)">Cancel</button>
          } @else {
            <button pwButton type="button" [busy]="busy() === 'approve'" [disabled]="!!busy() || !!item().old" (click)="approve.emit()">Approve</button>
            <button pwButton variant="secondary" type="button" [disabled]="!!busy()" (click)="asking.set(true)">Send back</button>
          }
        </div>
      </section>
    }
  `,
})
export class ProposalCard {
  readonly item = input.required<ApprovalItem>();
  /** Which of this card's actions runs now. */
  readonly busy = input<"approve" | "back" | null>(null);
  readonly approve = output<void>();
  readonly sendBack = output<string>();

  protected readonly look = LOOK;
  protected readonly labels = LOCALE_LABELS;
  protected readonly backHint = PROPOSAL_BACK_HINT;
  protected readonly oldText = PROPOSAL_OLD;
  protected readonly notLiveMark = NOT_LIVE_MARK;
  protected readonly siteUrl = liveSiteUrl();
  protected readonly asking = signal(false);
  protected readonly note = signal("");

  /** A category or tag: its name per language. */
  protected readonly terms = computed(() => {
    const data = this.item().proposal?.data;
    return data && "translations" in data ? data.translations : null;
  });
  /** A menu change: the menu now and after, new links marked. */
  protected readonly menu = computed(() => {
    const data = this.item().proposal?.data;
    if (!data || !("menuId" in data)) return null;
    const sides = [
      { title: "Now", lines: lines(data.before, keys(data.items), "Removed") },
      { title: "After", lines: lines(data.items, keys(data.before), "New", new Set(this.item().notLive)) },
    ];
    return { key: data.key, locale: data.locale, sides };
  });
  protected readonly title = computed(() => {
    const menu = this.menu();
    return menu ? (MENU_NAMES[menu.key] ?? menu.key) : this.item().title;
  });
}
