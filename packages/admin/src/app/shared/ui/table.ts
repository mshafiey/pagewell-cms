import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  Directive,
  input,
  model,
} from "@angular/core";
import { FOCUS_RING } from "./focus";

export interface Sort {
  key: string;
  dir: "asc" | "desc";
}

const TABLE =
  "relative w-full border-collapse text-sm [&_th]:border-b [&_th]:border-border [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-start [&_th]:text-xs [&_th]:font-semibold [&_th]:text-fg-faint [&_td]:border-b [&_td]:border-border [&_td]:px-3 [&_td]:py-3 [&_tbody_tr:hover]:bg-hover";

/**
 * Below `sm` each row becomes a card; each cell shows its `data-label` before the value
 * (leave `data-label` off the main cell, it then spans the card as the title).
 * The table is a block and the one grid column may shrink, so a long word wraps instead of widening every card (#369).
 */
const CARDS =
  "max-sm:block max-sm:[&_td]:min-w-0 max-sm:[&_td]:[overflow-wrap:anywhere] max-sm:[&_thead]:sr-only max-sm:[&_tbody]:grid max-sm:[&_tbody]:grid-cols-1 max-sm:[&_tbody]:gap-3 max-sm:[&_tr]:block max-sm:[&_tr]:rounded-xl max-sm:[&_tr]:border max-sm:[&_tr]:border-border max-sm:[&_tr]:bg-surface max-sm:[&_tr]:p-3 max-sm:[&_tr]:shadow-sm max-sm:[&_td]:flex max-sm:[&_td]:items-center max-sm:[&_td]:justify-between max-sm:[&_td]:gap-3 max-sm:[&_td]:border-0 max-sm:[&_td]:px-0 max-sm:[&_td]:py-1 max-sm:[&_td[data-label]]:before:text-xs max-sm:[&_td[data-label]]:before:text-fg-faint max-sm:[&_td[data-label]]:before:content-[attr(data-label)]";

/**
 * Table look: `<table pwTable>` (wrap it in a scrolling div for wide data; `relative` keeps sr-only headers inside that div).
 * `<table pwTable cards>` turns rows into cards on a phone (see `CARDS`).
 */
@Directive({
  selector: "table[pwTable]",
  host: { "[class]": "cards() ? table + ' ' + cardsClass : table" },
})
export class Table {
  readonly cards = input(false, { transform: booleanAttribute });
  protected readonly table = TABLE;
  protected readonly cardsClass = CARDS;
}

/**
 * Sortable column header. Cycles ascending → descending → off.
 * `<th pwSortHeader="title" [(sort)]="sort">Title</th>`
 */
@Component({
  selector: "th[pwSortHeader]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[attr.aria-sort]": "ariaSort()" },
  template: `
    <button type="button" (click)="toggle()" class="pw-press -mx-1 inline-flex items-center gap-1 rounded-sm px-1 hover:text-fg {{ focusRing }}">
      <ng-content />
      <svg viewBox="0 0 16 16" class="size-3.5" [class.opacity-30]="!dir()" aria-hidden="true" fill="currentColor">
        @if (dir() === "desc") {
          <path d="M4 6l4 5 4-5z" />
        } @else {
          <path d="M4 10l4-5 4 5z" />
        }
      </svg>
    </button>
  `,
})
export class SortHeader {
  readonly key = input.required<string>({ alias: "pwSortHeader" });
  readonly sort = model<Sort | null>(null);
  protected readonly focusRing = FOCUS_RING;
  protected readonly dir = computed(() => (this.sort()?.key === this.key() ? this.sort()?.dir : undefined));
  protected readonly ariaSort = computed(() => {
    const dir = this.dir();
    return dir === "asc" ? "ascending" : dir === "desc" ? "descending" : null;
  });

  protected toggle(): void {
    const dir = this.dir();
    this.sort.set(
      dir === undefined
        ? { key: this.key(), dir: "asc" }
        : dir === "asc"
          ? { key: this.key(), dir: "desc" }
          : null,
    );
  }
}
