import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import type { Locale } from "@pagewell/schemas";
import { localeName } from "../core/locale-name";
import { ALL_LOCALES, withLanguage, withMain } from "./languages";

/** The site's languages as ticks and, with more than one, the main language. The list has the main one first. */
@Component({
  selector: "pw-languages-field",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .field {
      margin-block-start: 0.6rem;
    }
  `,
  template: `
    <fieldset>
      <legend>Languages of your website</legend>
      @for (locale of all; track locale) {
        <label class="choice">
          <input type="checkbox" [checked]="chosen().includes(locale)" [disabled]="only() === locale"
            (change)="changed.emit(withLanguage(chosen(), locale, $any($event.target).checked))" />
          <span>{{ name(locale) }}</span>
        </label>
      }
      @if (!only()) {
        <label class="field">Main language
          <select (change)="changed.emit(withMain(chosen(), $any($event.target).value))">
            @for (locale of chosen(); track locale) {
              <option [value]="locale" [selected]="locale === chosen()[0]">{{ name(locale) }}</option>
            }
          </select>
        </label>
        <p class="muted">Visitors who read none of your languages see the main one.</p>
      }
    </fieldset>
  `,
})
export class LanguagesField {
  readonly chosen = input.required<readonly Locale[]>();
  readonly changed = output<Locale[]>();
  protected readonly all = ALL_LOCALES;
  protected readonly withLanguage = withLanguage;
  protected readonly withMain = withMain;
  protected readonly name = (locale: string) => localeName(locale);
  /** The one language of the site: it cannot be turned off. */
  protected readonly only = computed(() => (this.chosen().length === 1 ? this.chosen()[0] : undefined));
}
