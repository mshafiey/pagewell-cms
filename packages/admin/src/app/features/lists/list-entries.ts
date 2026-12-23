import { Component, computed, input, linkedSignal, output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { List } from "@pagewell/schemas";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { EmptyState } from "../../shared/ui/empty-state";
import { Control } from "../../shared/ui/form-field";
import { EntryPhoto } from "./entry-photo";
import {
  afterFor,
  ENTRY_FIELDS,
  type Entry,
  findEntries,
  LIST_LABELS,
  missingLanguages,
  word,
} from "./list-words";

/** Photos are asked for one by one: the first ones are enough to find a person. */
const PHOTOS_MAX = 30;

/** The entries of the open list: search, change, hide, move, copy, delete. The page does the work. */
@Component({
  selector: "pw-list-entries",
  imports: [FormsModule, Badge, Button, Control, EmptyState, EntryPhoto],
  template: `
    @if (list().entries.length === 0) {
      <pw-empty-state title="This list is still empty" icon="list" description="Visitors don’t see it until you add the first entry.">
        <button pwButton (click)="edit.emit(null)">{{ labels().add }}</button>
      </pw-empty-state>
    } @else {
      <input pwInput type="search" dir="auto" class="mb-3" placeholder="Search in this list" aria-label="Search in this list" [ngModel]="search()" (ngModelChange)="search.set($event)" />
      <ul class="space-y-2" aria-label="Entries">
        @for (r of rows(); track r.entry.id) {
          <li class="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3" [class.bg-surface-muted]="r.entry.hidden">
            @if (list().type === 'people') { <pw-entry-photo [mediaId]="r.index < photosMax ? r.entry.mediaId : undefined" /> }
            <!-- Phone: the words get their own line, the buttons sit under it. -->
            <div class="min-w-0 flex-1 basis-3/5 sm:basis-0">
              <p class="truncate font-medium"><bdi>{{ r.name || "(no name)" }}</bdi></p>
              @if (r.second) { <p class="truncate text-sm text-fg-muted"><bdi>{{ r.second }}</bdi></p> }
              <div class="mt-1 flex flex-wrap gap-1 empty:hidden">
                @if (r.group) { <pw-badge><bdi>{{ r.group }}</bdi></pw-badge> }
                @if (r.entry.hidden) { <pw-badge tone="warning">Hidden</pw-badge> }
                @if (r.missing) { <pw-badge tone="warning">Missing: {{ r.missing }}</pw-badge> }
              </div>
            </div>
            <div class="flex flex-wrap gap-1">
              @if (!search().trim()) {
                <button pwButton size="sm" variant="secondary" [attr.aria-label]="'Move ' + r.name + ' up'" [disabled]="busy() || r.index === 0" (click)="move(r.entry, r.index, -1)">↑</button>
                <button pwButton size="sm" variant="secondary" [attr.aria-label]="'Move ' + r.name + ' down'" [disabled]="busy() || r.index === list().entries.length - 1" (click)="move(r.entry, r.index, 1)">↓</button>
              }
              <button pwButton size="sm" variant="secondary" [attr.aria-label]="(r.entry.hidden ? 'Show ' : 'Hide ') + r.name" [disabled]="busy()" (click)="hide.emit(r.entry)">{{ r.entry.hidden ? "Show" : "Hide" }}</button>
              <button pwButton size="sm" variant="secondary" [attr.aria-label]="'Edit ' + r.name" [disabled]="busy()" (click)="edit.emit(r.entry)">Edit</button>
              <button pwButton size="sm" variant="secondary" [attr.aria-label]="'Copy ' + r.name" [disabled]="busy()" (click)="copy.emit(r.entry)">Copy</button>
              <button pwButton size="sm" variant="ghost" class="text-danger" [attr.aria-label]="'Delete ' + r.name" [disabled]="busy()" (click)="remove.emit(r.entry)">Delete</button>
            </div>
          </li>
        } @empty {
          <li class="p-3 text-fg-muted">Nothing found for “{{ search() }}”.</li>
        }
      </ul>
    }
  `,
})
export class ListEntries {
  readonly listId = input.required<string>();
  readonly list = input.required<List>();
  readonly busy = input(false);
  /** Null = a new entry. */
  readonly edit = output<Entry | null>();
  readonly hide = output<Entry>();
  readonly copy = output<Entry>();
  readonly remove = output<Entry>();
  readonly moved = output<{ entry: Entry; after: string | null }>();
  protected readonly photosMax = PHOTOS_MAX;
  /** Empty again when another list opens. */
  protected readonly search = linkedSignal({ source: this.listId, computation: () => "" });
  protected readonly labels = computed(() => LIST_LABELS[this.list().type]);
  protected readonly rows = computed(() => {
    const { type, entries } = this.list();
    const [first, second] = ENTRY_FIELDS[type].main;
    return findEntries(entries, this.search()).map((entry) => ({
      entry,
      index: entries.indexOf(entry),
      name: word(entry, first.key),
      second: word(entry, second.key),
      group: word(entry, "group"),
      missing: missingLanguages(type, entry),
    }));
  });

  protected move(entry: Entry, index: number, step: -1 | 1): void {
    this.moved.emit({ entry, after: afterFor(this.list().entries, index, step) });
  }
}
