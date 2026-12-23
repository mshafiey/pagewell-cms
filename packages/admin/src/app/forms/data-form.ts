import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from "@angular/core";
import type { RichTextDoc } from "@pagewell/schemas";
import { PhotoField } from "../media/photo-field";
import { RichTextEditor } from "../posts/rich-text-editor";
import { asList, type Data, type DataField } from "./data-fields";

const NO_TEXT: RichTextDoc = { type: "doc", content: [] };

/**
 * The inputs of one object, drawn from a list of fields; an entry of a list is a form of its own. It keeps
 * nothing: every change goes out as the whole new object. The part around it sets the language of the words.
 */
@Component({
  selector: "pw-data-form",
  imports: [PhotoField, RichTextEditor],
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
          <label class="field"><span lang="en">{{ f.label }}{{ f.rows ? " (one per line)" : "" }}</span>
            <textarea rows="4" [attr.maxlength]="f.max" [value]="text(f.key)" (input)="typed(f.key, $event)"></textarea>
          </label>
        }
        @case ("lines") {
          <label class="field"><span lang="en">{{ f.label }} (one per line)</span>
            <textarea rows="4" [value]="lines(f.key)" (input)="typedLines(f.key, $event)"></textarea>
          </label>
        }
        @case ("rich") {
          <pw-rich-text-editor [label]="f.label" [doc]="doc(f.key)" (changed)="set(f.key, $event)" />
        }
        @case ("number") {
          <label class="field"><span lang="en">{{ f.label }}</span>
            <input type="number" step="any" [value]="text(f.key)" (input)="typedNumber(f.key, $event)" />
          </label>
        }
        @case ("check") {
          <label class="field"><input type="checkbox" [checked]="now()[f.key] === true" (change)="set(f.key, $any($event.target).checked)" /> <span lang="en">{{ f.label }}</span></label>
        }
        @case ("choice") {
          <label class="field"><span lang="en">{{ f.label }}</span>
            <select lang="en" (change)="typed(f.key, $event)">
              <option value="">—</option>
              @for (c of f.choices; track c) { <option [value]="c" [selected]="c === now()[f.key]">{{ f.names?.[c] ?? c }}</option> }
            </select>
          </label>
        }
        @case ("ticks") {
          <fieldset class="stack">
            <legend lang="en">{{ f.label }}</legend>
            @for (c of f.choices; track c) {
              <label class="field"><input type="checkbox" [checked]="picked(f.key).includes(c)" (change)="pick(f.key, f.choices, c)" /> <span lang="en">{{ c }}</span></label>
            }
          </fieldset>
        }
        @case ("photo") {
          <pw-photo-field [label]="f.label" [mediaId]="text(f.key) || null" (changed)="set(f.key, $event ?? undefined)" />
        }
        @case ("group") {
          <fieldset>
            <legend lang="en">{{ f.label }}</legend>
            <pw-data-form [fields]="f.fields" [value]="group(f.key)" (changed)="set(f.key, $event)" />
            @if (f.optional) { <p class="muted" lang="en">Leave every box empty to remove it.</p> }
          </fieldset>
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
  /** `value` with the changes made since the last render: two quick ones must both stay. */
  protected readonly now = linkedSignal(() => this.value());

  protected text(key: string): string {
    return String(this.now()[key] ?? "");
  }

  protected lines(key: string): string {
    return asList<string>(this.now()[key]).join("\n");
  }

  protected picked(key: string): string[] {
    return asList<string>(this.now()[key]);
  }

  protected entries(key: string): Data[] {
    return asList<Data>(this.now()[key]);
  }

  protected group(key: string): Data {
    return (this.now()[key] as Data | undefined) ?? {};
  }

  protected doc(key: string): RichTextDoc {
    return (this.now()[key] as RichTextDoc | undefined) ?? NO_TEXT;
  }

  protected set(key: string, value: unknown): void {
    this.now.update((data) => ({ ...data, [key]: value }));
    this.changed.emit(this.now());
  }

  protected typed(key: string, event: Event): void {
    this.set(key, (event.target as HTMLInputElement | HTMLTextAreaElement).value);
  }

  protected typedNumber(key: string, event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.set(key, value === "" ? undefined : Number(value));
  }

  /** Empty lines stay while the person types; `clean` drops them on save. */
  protected typedLines(key: string, event: Event): void {
    this.set(key, (event.target as HTMLTextAreaElement).value.split("\n"));
  }

  /** Ticks or unticks one; the list keeps the order of the choices, not of the clicks. */
  protected pick(key: string, choices: readonly string[], choice: string): void {
    const now = this.picked(key);
    this.set(
      key,
      choices.filter((c) => now.includes(c) !== (c === choice)),
    );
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
