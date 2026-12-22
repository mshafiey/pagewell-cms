import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { asList, type Data, type DataField } from "./data-fields";

/**
 * The inputs of one object, drawn from a list of fields; an entry of a list is a form of its own. It keeps
 * nothing: every change goes out as the whole new object. The part around it sets the language of the words.
 */
@Component({
  selector: "pw-data-form",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "stack" },
  styles: `
    :host {
      display: block;
    }
    fieldset {
      min-inline-size: 0;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 1rem;
    }
  `,
  template: `
    @for (f of fields(); track f.key) {
      @switch (f.kind) {
        @case ("text") {
          <label class="field"><span lang="en">{{ f.label }}</span>
            <input [attr.maxlength]="f.max" [value]="text(f.key)" (input)="typed(f.key, $event)" />
          </label>
        }
        @case ("area") {
          <label class="field"><span lang="en">{{ f.label }}</span>
            <textarea rows="4" [attr.maxlength]="f.max" [value]="text(f.key)" (input)="typed(f.key, $event)"></textarea>
          </label>
        }
        @case ("lines") {
          <label class="field"><span lang="en">{{ f.label }} (one per line)</span>
            <textarea rows="4" [value]="lines(f.key)" (input)="typedLines(f.key, $event)"></textarea>
          </label>
        }
        @case ("entries") {
          <fieldset class="stack">
            <legend lang="en">{{ f.label }}</legend>
            @for (entry of entries(f.key); track $index; let i = $index) {
              <fieldset class="stack">
                <legend lang="en">{{ f.one }} {{ i + 1 }}</legend>
                <pw-data-form [fields]="f.fields" [value]="entry" (changed)="setEntry(f.key, i, $event)" />
                <button type="button" class="secondary" lang="en" (click)="remove(f.key, i); add.focus()">Remove {{ f.one }} {{ i + 1 }}</button>
              </fieldset>
            }
            <button #add type="button" class="secondary" lang="en" (click)="set(f.key, [...entries(f.key), {}])">Add {{ f.one }}</button>
          </fieldset>
        }
      }
    }
  `,
})
export class DataForm {
  readonly fields = input.required<readonly DataField[]>();
  readonly value = input.required<Data>();
  readonly changed = output<Data>();

  protected text(key: string): string {
    return String(this.value()[key] ?? "");
  }

  protected lines(key: string): string {
    return asList<string>(this.value()[key]).join("\n");
  }

  protected entries(key: string): Data[] {
    return asList<Data>(this.value()[key]);
  }

  protected set(key: string, value: unknown): void {
    this.changed.emit({ ...this.value(), [key]: value });
  }

  protected typed(key: string, event: Event): void {
    this.set(key, (event.target as HTMLInputElement | HTMLTextAreaElement).value);
  }

  /** Empty lines stay while the person types; `clean` drops them on save. */
  protected typedLines(key: string, event: Event): void {
    this.set(key, (event.target as HTMLTextAreaElement).value.split("\n"));
  }

  protected setEntry(key: string, index: number, entry: Data): void {
    this.set(
      key,
      this.entries(key).map((e, i) => (i === index ? entry : e)),
    );
  }

  protected remove(key: string, index: number): void {
    this.set(
      key,
      this.entries(key).filter((_, i) => i !== index),
    );
  }
}
