import { Directionality } from "@angular/cdk/bidi";
import { ChangeDetectionStrategy, Component, ElementRef, inject, input, model } from "@angular/core";
import { FOCUS_RING, uid } from "./focus";

export interface TabItem {
  id: string;
  label: string;
  /** Shown as a small number after the label (e.g. posts per status). */
  count?: number;
}

/**
 * Tabs (WAI-ARIA tabs pattern, automatic activation, arrow keys follow RTL). The caller renders
 * only the selected panel's content inside: `<pw-tabs [tabs]="t" [(selected)]="s">@switch (s) {…}</pw-tabs>`.
 */
@Component({
  selector: "pw-tabs",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block" },
  template: `
    <div role="tablist" class="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]" (keydown)="onKey($event)">
      @for (tab of tabs(); track tab.id) {
        <button class="pw-press"
          type="button"
          role="tab"
          [id]="base + '-' + tab.id"
          [attr.aria-selected]="tab.id === selected()"
          [attr.aria-controls]="tab.id === selected() ? base + '-panel' : null"
          [tabIndex]="tab.id === selected() ? 0 : -1"
          (click)="selected.set(tab.id)"
          [class]="tabClass(tab.id)"
        >
          {{ tab.label }}
          @if (tab.count !== undefined) {
            <span class="rounded-full px-1.5 text-xs tabular-nums {{ tab.id === selected() ? 'bg-primary-hover' : 'bg-muted' }}">{{ tab.count }}</span>
          }
        </button>
      }
    </div>
    <div role="tabpanel" tabindex="0" [id]="base + '-panel'" [attr.aria-labelledby]="base + '-' + selected()" class="pt-4 {{ focusRing }}">
      <ng-content />
    </div>
  `,
})
export class Tabs {
  readonly tabs = input.required<TabItem[]>();
  readonly selected = model.required<string>();
  protected readonly base = uid("tabs");
  protected readonly focusRing = FOCUS_RING;
  private readonly dir = inject(Directionality, { optional: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected tabClass(id: string): string {
    const state =
      id === this.selected()
        ? "border-primary bg-primary text-primary-fg"
        : "border-border bg-surface text-fg-muted hover:bg-hover hover:text-fg";
    return `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${FOCUS_RING} ${state}`;
  }

  protected onKey(event: KeyboardEvent): void {
    const ids = this.tabs().map((t) => t.id);
    const i = ids.indexOf(this.selected());
    const step = this.dir?.value === "rtl" ? -1 : 1;
    const moves: Record<string, number> = {
      ArrowRight: (i + step + ids.length) % ids.length,
      ArrowLeft: (i - step + ids.length) % ids.length,
      Home: 0,
      End: ids.length - 1,
    };
    const target = moves[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.selected.set(ids[target] as string);
    queueMicrotask(() =>
      this.host.nativeElement.querySelector<HTMLElement>('[role="tab"][tabindex="0"]')?.focus(),
    );
  }
}
