import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { Component, computed, inject, signal } from "@angular/core";
import { type ListSummary, type Locale, listNameIn } from "@pagewell/schemas";
import { mainLocale } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { DialogFrame } from "../../shared/ui/dialog";
import { Control } from "../../shared/ui/form-field";
import { Icon, type IconName } from "../../shared/ui/icon";
import { findKinds, type SectionKind, sectionGroups } from "./new-section.logic";

export interface SectionPickerData {
  title: string;
  lists: readonly ListSummary[];
  locale: Locale;
}
/** The chosen kind; `list`: the list it shows, or "new" for a new one. */
export type PickedSection = { kind: SectionKind; list?: string };

export const NEW_LIST = "new";
const PICTURES: Record<string, IconName> = {
  Basics: "layout",
  "From your lists": "lines",
  "Café and shop": "bag",
  Company: "building",
  News: "cat-news",
  Personal: "user",
};
const GROUPS = sectionGroups();

/** "+ Add section" and "Replace": every kind by group, with a search; a list section asks which list (31.12). */
@Component({
  selector: "pw-section-picker",
  imports: [Button, Control, DialogFrame, Icon],
  template: `
    <pw-dialog [title]="data.title">
      @if (asking(); as kind) {
        <fieldset>
          <legend class="text-sm font-semibold">Which list?</legend>
          <div class="mt-2 flex flex-col gap-2">
            @for (l of listsOf(kind); track l.id) {
              <button pwButton variant="secondary" type="button" class="justify-between" (click)="ref.close({ kind, list: l.id })">
                <span>{{ nameOf(l) }}</span><span class="text-xs text-fg-muted">{{ entriesOf(l) }}</span>
              </button>
            }
            <button pwButton variant="secondary" type="button" (click)="ref.close({ kind, list: newList })"><pw-icon name="plus" class="size-4" />New list</button>
          </div>
        </fieldset>
      } @else {
        <input pwInput dir="auto" type="search" class="w-full" placeholder="Search, for example: prices" aria-label="Search sections"
          [value]="search()" (input)="search.set($any($event.target).value)" />
        @for (g of shown(); track g.name) {
          <h3 class="mt-4 text-xs font-semibold uppercase tracking-wide text-fg-muted">{{ g.name }}</h3>
          <ul class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            @for (k of g.kinds; track k.type) {
              <li>
                <button type="button" class="pw-press flex min-h-16 w-full items-center gap-3 rounded-xl border border-border px-3 py-2 text-start text-sm hover:border-primary" (click)="choose(k)">
                  <span class="grid size-10 shrink-0 place-items-center rounded-lg bg-subtle"><pw-icon [name]="picture(g.name)" class="size-5" /></span>
                  <span class="min-w-0">
                    <span class="block font-medium">{{ k.name }}</span>
                    @if (isEmpty(k)) { <span class="block text-xs text-warning">Its list is empty</span> }
                  </span>
                </button>
              </li>
            }
          </ul>
        } @empty {
          <p class="mt-4 text-sm text-fg-muted">No section has this name. Try another word.</p>
        }
      }
      <ng-container footer>
        <button pwButton variant="secondary" type="button" (click)="ref.close()">Cancel</button>
      </ng-container>
    </pw-dialog>
  `,
})
export class SectionPicker {
  protected readonly data = inject<SectionPickerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<PickedSection>>(DialogRef);
  protected readonly search = signal("");
  protected readonly shown = computed(() => findKinds(GROUPS, this.search()));
  protected readonly asking = signal<SectionKind | null>(null);
  protected readonly newList = NEW_LIST;

  protected picture = (group: string): IconName => PICTURES[group] ?? "layout";
  protected listsOf = (kind: SectionKind) => this.data.lists.filter((l) => l.type === kind.list);
  protected nameOf = (l: ListSummary) => listNameIn(l.texts, this.data.locale, mainLocale());
  protected entriesOf = (l: ListSummary) => (l.entries === 1 ? "1 entry" : `${l.entries} entries`);
  /** A list section whose lists have nothing in them yet shows nothing to visitors. */
  protected isEmpty = (kind: SectionKind) => !!kind.list && this.listsOf(kind).every((l) => l.entries === 0);

  protected choose(kind: SectionKind): void {
    const lists = this.listsOf(kind);
    if (!kind.list) this.ref.close({ kind });
    else if (lists.length === 0) this.ref.close({ kind, list: NEW_LIST });
    else if (lists.length === 1) this.ref.close({ kind, list: lists[0]?.id });
    else this.asking.set(kind);
  }
}
