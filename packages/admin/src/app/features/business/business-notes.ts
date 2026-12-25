import { ChangeDetectionStrategy, Component, input, output, signal } from "@angular/core";
import type { AiNote } from "@pagewell/schemas";
import { shortDate } from "../../shared/short-date";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";

/**
 * "Waiting for your AI (n)": notes the AI starts with next time. A person can write one, mark it done
 * (handled without the AI) or remove it, and look at the done ones (22.3).
 */
@Component({
  selector: "pw-business-notes",
  imports: [Button, Card],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section pwPanel class="grid gap-3" aria-labelledby="notes-title">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="notes-title" class="grow font-semibold">Waiting for your AI ({{ notes().length }})</h2>
        <button pwButton size="sm" variant="ai" (click)="add.emit()">Write a note</button>
      </div>
      @if (notes().length === 0) {
        <p class="text-sm text-fg-muted">No notes. Write one; your AI starts with it next time.</p>
      }
      <ul class="grid gap-2" aria-label="Notes waiting for your AI">
        @for (n of notes(); track n.id) {
          <li class="flex flex-wrap items-start gap-2 rounded-lg bg-ai-soft p-3 text-sm">
            <p dir="auto" class="min-w-0 grow basis-60 whitespace-pre-line text-fg">{{ n.text }}@if (n.item; as item) {<small class="block text-fg-muted">About: {{ item.slug }}</small>}</p>
            <span class="flex gap-1">
              <button pwButton size="sm" variant="secondary" (click)="markDone.emit(n.id)">Mark done</button>
              <button pwButton size="sm" variant="ghost" (click)="remove.emit(n.id)">Remove</button>
            </span>
          </li>
        }
      </ul>
      <div>
        <button pwButton size="sm" variant="ghost" [attr.aria-expanded]="open()" (click)="toggle()">Done notes</button>
      </div>
      @if (open()) {
        @if (done(); as list) {
          <ul class="grid gap-2" aria-label="Done notes">
            @for (n of list; track n.id) {
              <li class="flex flex-wrap items-start gap-2 rounded-lg bg-subtle p-3 text-sm">
                <p dir="auto" class="min-w-0 grow basis-60 whitespace-pre-line text-fg-muted">{{ n.text }}</p>
                @if (n.doneAt) { <small class="text-fg-muted">Done {{ date(n.doneAt) }}</small> }
                <button pwButton size="sm" variant="ghost" (click)="remove.emit(n.id)">Remove</button>
              </li>
            } @empty {
              <li class="text-sm text-fg-muted">No done notes yet.</li>
            }
          </ul>
        }
      }
    </section>
  `,
})
export class BusinessNotes {
  readonly notes = input.required<AiNote[]>();
  /** `null` until the done list was asked for. */
  readonly done = input<AiNote[] | null>(null);
  readonly add = output<void>();
  readonly markDone = output<string>();
  readonly remove = output<string>();
  readonly showDone = output<void>();
  protected readonly open = signal(false);
  protected readonly date = shortDate;

  protected toggle(): void {
    this.open.update((v) => !v);
    if (this.open()) this.showDone.emit();
  }
}
