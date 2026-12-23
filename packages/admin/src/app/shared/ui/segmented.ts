import { Directionality } from "@angular/cdk/bidi";
import { ChangeDetectionStrategy, Component, ElementRef, inject, input, model } from "@angular/core";
import { FOCUS_RING } from "./focus";

export interface SegmentedOption {
  id: string;
  label: string;
  /** Shown as a small number after the label (e.g. posts per status). */
  count?: number;
}

/**
 * Segmented pill filter (style D): one choice of a few, no panel below (use `pw-tabs` for panels).
 * A radio group: arrow keys move the choice and follow RTL. `<pw-segmented label="Show" [options]="o" [(selected)]="s" />`
 */
@Component({
  selector: "pw-segmented",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block max-w-full overflow-x-auto [scrollbar-width:none]" },
  template: `
    <div role="radiogroup" [attr.aria-label]="label()" class="inline-flex gap-0.5 rounded-full bg-fg/5 p-1" (keydown)="onKey($event)">
      @for (option of options(); track option.id) {
        <button class="pw-press"
          type="button"
          role="radio"
          [attr.aria-checked]="option.id === selected()"
          [tabIndex]="option.id === selected() ? 0 : -1"
          (click)="selected.set(option.id)"
          [class]="optionClass(option.id)"
        >
          {{ option.label }}
          @if (option.count !== undefined) {
            <span class="text-xs text-fg-faint tabular-nums">{{ option.count }}</span>
          }
        </button>
      }
    </div>
  `,
})
export class Segmented {
  readonly label = input.required<string>();
  readonly options = input.required<SegmentedOption[]>();
  readonly selected = model.required<string>();
  private readonly dir = inject(Directionality, { optional: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected optionClass(id: string): string {
    const state = id === this.selected() ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg";
    return `inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap ${FOCUS_RING} ${state}`;
  }

  protected onKey(event: KeyboardEvent): void {
    const step = this.dir?.value === "rtl" ? -1 : 1;
    const deltas: Record<string, number> = { ArrowRight: step, ArrowLeft: -step, ArrowDown: 1, ArrowUp: -1 };
    const delta = deltas[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    const ids = this.options().map((o) => o.id);
    const next = ids[(ids.indexOf(this.selected()) + delta + ids.length) % ids.length];
    if (next) this.selected.set(next);
    queueMicrotask(() =>
      this.host.nativeElement.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus(),
    );
  }
}
