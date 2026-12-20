import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import type { PluginScreenField } from "@pagewell/schemas";
import type { FormValues } from "./screen-form";

/** One input per field of an app's form (a schema screen or the app's settings); text shows as text. */
@Component({
  selector: "pw-screen-fields",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (f of fields(); track f.key) {
      @switch (f.kind) {
        @case ("textarea") {
          <label class="field">{{ f.label }}
            <textarea [name]="f.key" rows="5" [attr.maxlength]="f.maxLength" [value]="values()[f.key]" (input)="set(f.key, value($event))"></textarea>
          </label>
        }
        @case ("checkbox") {
          <label class="field"><input type="checkbox" [name]="f.key" [checked]="values()[f.key] === true" (change)="set(f.key, checked($event))" /> {{ f.label }}</label>
        }
        @case ("choice") {
          <label class="field">{{ f.label }}
            <select [name]="f.key" [value]="values()[f.key]" (change)="set(f.key, value($event))">
              <option value="">—</option>
              @for (c of f.choices; track c) { <option [value]="c">{{ c }}</option> }
            </select>
          </label>
        }
        @default {
          <label class="field">{{ f.label }}
            <input [name]="f.key" [type]="f.kind === 'number' ? 'number' : 'text'" [attr.maxlength]="f.maxLength" [value]="values()[f.key]" (input)="set(f.key, value($event))" />
          </label>
        }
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
}
