import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import type { BusinessProfile, Locale } from "@pagewell/schemas";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { PARTS, type Part, partLines, textFor } from "./business-parts";

/** The profile as plain cards (design `View`), each with Edit. Empty parts show only when `showEmpty`. */
@Component({
  selector: "pw-business-cards",
  imports: [Button, Card],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-3 lg:grid-cols-2">
      @for (c of cards(); track c.part.key) {
        <section pwPanel class="grid content-start gap-2" [attr.aria-label]="c.part.label">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-fg-muted">{{ c.part.label }}</h3>
            @if (canEdit()) {
              <button pwButton size="sm" variant="ghost" (click)="edit.emit(c.part)" [attr.aria-label]="'Edit ' + c.part.label">Edit</button>
            }
          </div>
          @if (c.lines.length === 0) {
            <p class="text-sm text-fg-faint">Not filled in yet.</p>
          } @else if (c.part.kind === "text") {
            <p dir="auto" class="whitespace-pre-line">{{ c.lines[0] }}</p>
          } @else if (c.part.key === "tone") {
            <p class="flex flex-wrap gap-1.5">
              @for (l of c.lines; track $index) { <span dir="auto" class="rounded-full bg-primary-soft px-2.5 py-0.5 text-sm text-primary-soft-fg">{{ l }}</span> }
            </p>
          } @else {
            <ul class="grid gap-1">
              @for (l of c.lines; track $index) { <li dir="auto">{{ l }}</li> }
            </ul>
          }
        </section>
      }
    </div>
  `,
})
export class BusinessCards {
  readonly profile = input.required<BusinessProfile>();
  readonly locale = input.required<Locale>();
  readonly canEdit = input(false);
  readonly showEmpty = input(false);
  readonly edit = output<Part>();

  protected readonly cards = computed(() => {
    const text = textFor(this.profile(), this.locale());
    return PARTS.map((part) => ({ part, lines: partLines(text, part.key) })).filter(
      (c) => this.showEmpty() || c.lines.length > 0,
    );
  });
}
