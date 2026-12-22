import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";

let count = 0;

/** One line of text with its label, a hint and the problem of this field right under it. It keeps nothing. */
@Component({
  selector: "pw-text-field",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    p {
      margin-block: 0.3rem 0;
      font-size: 0.9rem;
    }
  `,
  template: `
    <label class="field">{{ label() }}
      <input [type]="type()" [attr.dir]="dir()" [attr.lang]="lang()" [attr.maxlength]="max()" [attr.autocomplete]="autocomplete()"
        [value]="value()" [attr.aria-invalid]="problem() ? true : null" [attr.aria-describedby]="id"
        (input)="changed.emit($any($event.target).value)" />
    </label>
    <div [id]="id">
      @if (problem()) { <p class="error">{{ problem() }}</p> }
      @if (hint()) { <p class="muted">{{ hint() }}</p> }
    </div>
  `,
})
export class TextField {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly type = input("text");
  readonly max = input<number>();
  readonly hint = input("");
  readonly problem = input("");
  /** The direction and language of what is typed, when it is not the admin's own. */
  readonly dir = input<string>();
  readonly lang = input<string>();
  readonly autocomplete = input("off");
  readonly changed = output<string>();
  protected readonly id = `pw-text-field-${++count}`;
}
