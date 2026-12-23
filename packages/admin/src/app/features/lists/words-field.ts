import { Component, input } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { Locale } from "@pagewell/schemas";
import { directionOf, languageLabel, siteLocales } from "../../shared/site-languages";
import { Control } from "../../shared/ui/form-field";

/** One word field with a box per site language. It writes into `values`. */
@Component({
  selector: "pw-words-field",
  imports: [FormsModule, Control],
  host: { class: "block" },
  template: `
    <fieldset class="space-y-2">
      <legend class="mb-1.5 text-sm font-medium text-fg">{{ label() }}</legend>
      @for (l of locales(); track l) {
        <label class="grid gap-1 text-xs text-fg-muted sm:grid-cols-[6rem_1fr] sm:items-center sm:gap-3">
          <span>{{ languageLabel(l) }}</span>
          @if (long()) {
            <textarea pwTextarea rows="2" [dir]="dir(l)" [name]="name() + '-' + l" [attr.maxlength]="max()" [placeholder]="hint(l)" [(ngModel)]="values()[l]"></textarea>
          } @else {
            <input pwInput [dir]="dir(l)" [name]="name() + '-' + l" [attr.maxlength]="max()" [placeholder]="hint(l)" [(ngModel)]="values()[l]" />
          }
        </label>
      }
    </fieldset>
  `,
})
export class WordsField {
  readonly label = input.required<string>();
  readonly name = input.required<string>();
  readonly values = input.required<Record<Locale, string>>();
  readonly example = input<string>();
  readonly long = input(false);
  readonly max = input.required<number>();
  protected readonly locales = siteLocales;
  protected readonly languageLabel = languageLabel;
  protected readonly dir = directionOf;

  /** The example is English, so it shows only in a box that is written the same way. */
  protected hint(locale: Locale): string {
    const example = this.example();
    return example && locale === this.locales()[0] && this.dir(locale) === "ltr"
      ? `For example: ${example}`
      : "";
  }
}
