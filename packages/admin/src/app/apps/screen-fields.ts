import { NgTemplateOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import type { PluginScreenField } from "@pagewell/schemas";
import { type FormValues, listEntries } from "./screen-form";

/**
 * One input per field of an app's form (a schema screen or the app's settings); text shows as text.
 * A list is a text box with one entry per line, or a tick per choice; a group is a box of its own
 * inputs, whose values sit under `<group>.<field>`.
 */
@Component({
  selector: "pw-screen-fields",
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    fieldset {
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 1rem;
    }
  `,
  template: `
    <ng-template #one let-f let-key="key">
      @switch (f.kind) {
        @case ("textarea") {
          <label class="field">{{ f.label }}
            <textarea [name]="key" rows="5" [attr.maxlength]="f.maxLength" [value]="values()[key]" (input)="set(key, value($event))"></textarea>
          </label>
        }
        @case ("checkbox") {
          <label class="field"><input type="checkbox" [name]="key" [checked]="values()[key] === true" (change)="set(key, checked($event))" /> {{ f.label }}</label>
        }
        @case ("choice") {
          <label class="field">{{ f.label }}
            <select [name]="key" [value]="values()[key]" (change)="set(key, value($event))">
              <option value="">—</option>
              @for (c of f.choices; track c) { <option [value]="c">{{ c }}</option> }
            </select>
          </label>
        }
        @default {
          <label class="field">{{ f.label }}
            <input [name]="key" [type]="f.kind === 'number' ? 'number' : 'text'" [attr.maxlength]="f.maxLength" [value]="values()[key]" (input)="set(key, value($event))" />
          </label>
        }
      }
    </ng-template>

    @for (f of fields(); track f.key) {
      @if (f.kind === "group") {
        <fieldset class="stack">
          <legend>{{ f.label }}</legend>
          @for (g of f.fields; track g.key) {
            <ng-container *ngTemplateOutlet="one; context: { $implicit: g, key: f.key + '.' + g.key }" />
          }
          <p class="muted">Leave every box empty to remove it.</p>
        </fieldset>
      } @else if (f.kind === "list" && f.item === "choice") {
        <fieldset class="stack">
          <legend>{{ f.label }}</legend>
          @for (c of f.choices; track c) {
            <label class="field"><input type="checkbox" [name]="f.key" [value]="c" [checked]="picked(f.key, c)" (change)="pick(f.key, c, checked($event))" /> {{ c }}</label>
          }
        </fieldset>
      } @else if (f.kind === "list") {
        <label class="field">{{ f.label }}
          <textarea [name]="f.key" rows="4" [value]="values()[f.key]" (input)="set(f.key, value($event))"></textarea>
          <span class="muted">One per line.</span>
        </label>
      } @else {
        <ng-container *ngTemplateOutlet="one; context: { $implicit: f, key: f.key }" />
      }
    }
  `,
})
export class ScreenFields {
  readonly fields = input.required<readonly PluginScreenField[]>();
  readonly values = input.required<FormValues>();
  /** One input changed: its key and new value. */
  readonly changed = output<{ key: string; value: string | boolean }>();
  protected readonly value = (e: Event) => (e.target as HTMLInputElement).value;
  protected readonly checked = (e: Event) => (e.target as HTMLInputElement).checked;

  protected set(key: string, value: string | boolean): void {
    this.changed.emit({ key, value });
  }

  protected picked(key: string, choice: string): boolean {
    return listEntries(this.values()[key]).includes(choice);
  }

  /** Ticks keep the order of the choices, so a save never reorders the list by click order. */
  protected pick(key: string, choice: string, on: boolean): void {
    const field = this.fields().find((f) => f.key === key);
    const now = new Set(listEntries(this.values()[key]));
    if (on) now.add(choice);
    else now.delete(choice);
    this.set(key, (field?.choices ?? []).filter((c) => now.has(c)).join("\n"));
  }
}
