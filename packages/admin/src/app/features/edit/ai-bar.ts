import { Component, computed, inject, input, output, signal } from "@angular/core";
import { changeGroups, newestAiStep } from "../../shared/apply-dialog";
import type { Running } from "../../shared/running";
import { SiteDraftStore } from "../../shared/site-draft.store";
import { Button } from "../../shared/ui/button";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { Icon } from "../../shared/ui/icon";

const MADE = "Your AI made this test website.";
const NOT_LIVE = "Nothing is live until you press Apply. Look around and change what you like.";

/** The calm bar over the editor while the test preview holds changes of the owner's AI (31.20). Never applies. */
@Component({
  selector: "pw-ai-bar",
  imports: [Button, Icon],
  template: `
    @if (step(); as s) {
      <section aria-label="Changes of your AI" class="border-b border-border bg-primary-soft px-3 py-2 text-sm text-primary-soft-fg min-[700px]:px-4.5">
        <div class="flex flex-wrap items-center gap-2">
          <pw-icon name="sparkle" class="size-5 shrink-0" />
          <p class="min-w-0 flex-1"><b>{{ made }}</b><span class="hidden min-[700px]:inline"> {{ notLive }}</span></p>
          <button pwButton size="sm" variant="secondary" type="button" [attr.aria-expanded]="open()" (click)="open.set(!open())">What changed</button>
          @if (canThrow()) {
            <button pwButton size="sm" variant="secondary" type="button" [disabled]="running().is()" [busy]="running().is('apply')" (click)="ask()">Throw away</button>
          }
          <button pwButton size="sm" type="button" (click)="draft.aiBarClosed.set(s.id)">Keep testing</button>
        </div>
        @if (open()) {
          @for (g of groups(); track g.reach) {
            <h3 class="mt-2 text-xs font-semibold">{{ g.reach }}</h3>
            <ul class="list-disc ps-5 text-xs">
              @for (c of g.changes; track $index) { <li><bdi>{{ c }}</bdi></li> }
            </ul>
          }
        }
      </section>
    }
  `,
})
export class AiBar {
  readonly running = input.required<Running>();
  /** Every change of the test preview is thrown away, as one step Undo takes back. */
  readonly throwAway = output<void>();
  protected readonly draft = inject(SiteDraftStore);
  private readonly confirm = inject(ConfirmService);
  protected readonly made = MADE;
  protected readonly notLive = NOT_LIVE;
  protected readonly open = signal(false);
  /** Shown while an AI step waits that the owner did not close the bar for. */
  protected readonly step = computed(() => {
    const step = newestAiStep(this.draft.applyData());
    return step && step.id !== this.draft.aiBarClosed() ? step : undefined;
  });
  protected readonly groups = computed(() => changeGroups(this.draft.applyData(), true));
  /** Throwing away is for those who may apply, as in the Apply dialog. */
  protected readonly canThrow = computed(() => this.draft.draft()?.canApply === true);

  protected async ask(): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Throw away all changes",
      message:
        "Everything that is not on the website yet goes away: the changes of your AI and your own. The website stays as it is.",
      confirmLabel: "Throw away",
      danger: true,
    });
    if (ok) this.throwAway.emit();
  }
}
