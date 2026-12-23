import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import type { BusinessProfileView, Locale } from "@pagewell/schemas";
import { Running } from "../../shared/running";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { draftChanges } from "./business-changes";

/** Draft from your AI (design 2A): the list of changes, then Approve, Edit first or Discard. */
@Component({
  selector: "pw-business-draft",
  imports: [Badge, Button, Card],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section pwPanel class="grid gap-4 ring-2 ring-ai-soft">
      <div class="grid gap-1">
        <p><pw-badge tone="ai">Draft</pw-badge></p>
        <h2 class="text-lg font-semibold">Your AI wrote a draft</h2>
        <p class="text-fg-muted">
          Saved {{ saved() }}. Check the {{ changes().length }} {{ changes().length === 1 ? "change" : "changes" }} below,
          then approve. Nothing is used until you do.
        </p>
      </div>
      @if (changes().length === 0) {
        <p class="text-fg-muted">Nothing changes in this language. Switch the language above, or approve to keep it.</p>
      }
      <ul class="grid gap-3">
        @for (c of changes(); track c.label) {
          <li class="grid gap-1 rounded-lg bg-subtle p-3">
            <p class="flex items-center gap-2 text-sm font-semibold">
              {{ c.label }} <pw-badge [tone]="c.kind === 'new' ? 'success' : 'warning'">{{ c.kind === "new" ? "New" : "Changed" }}</pw-badge>
            </p>
            @for (l of c.before; track $index) { <p dir="auto" class="text-sm text-fg-faint line-through">{{ l }}</p> }
            @for (l of c.after; track $index) { <p dir="auto">{{ l }}</p> }
          </li>
        }
      </ul>
      @if (canManage()) {
      <div class="flex flex-wrap gap-2">
        <button pwButton [busy]="running().is('approve')" (click)="approve.emit()">Approve</button>
        <button pwButton variant="secondary" (click)="editFirst.emit()">Edit first</button>
        <button pwButton variant="ghost" [busy]="running().is('discard')" (click)="discard.emit()">Discard</button>
      </div>
      } @else {
        <p class="text-sm text-fg-muted">An owner or admin answers this draft.</p>
      }
    </section>
  `,
})
export class BusinessDraft {
  readonly view = input.required<BusinessProfileView>();
  readonly locale = input.required<Locale>();
  /** Whether this person may answer the draft; the server checks too. */
  readonly canManage = input(false);
  /** The page's running action: the button that started it shows busy. */
  readonly running = input(new Running());
  readonly approve = output<void>();
  readonly editFirst = output<void>();
  readonly discard = output<void>();

  protected readonly changes = computed(() => {
    const { live, draft } = this.view();
    return draft ? draftChanges(live, draft, this.locale()) : [];
  });
  /** In the owner's own time zone. */
  protected readonly saved = computed(() => {
    const at = this.view().draftUpdatedAt;
    return at ? new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";
  });
}
