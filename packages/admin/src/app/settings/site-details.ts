import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { dirOf } from "@pagewell/i18n";
import type { Locale } from "@pagewell/schemas";
import { Api } from "../core/api";
import { localeName } from "../core/locale-name";
import { Site } from "../core/site";
import type { HoldsWork } from "../core/unsaved.guard";
import { TextField } from "../forms/text-field";
import { LanguagesField } from "../site-setup/languages-field";
import { SettingsEditor } from "./settings-editor";
import {
  isChanged,
  missingNames,
  onTopOf,
  placeOf,
  SITE_TEXTS,
  type SiteForm,
  siteForm,
  siteInput,
  siteProblems,
  withLocales,
} from "./site-form";

/** The site's name, slogan, address and phone in each language, and the languages. Live at once. */
@Component({
  selector: "pw-site-details",
  imports: [RouterLink, TextField, LanguagesField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  template: `
    <p><a routerLink="/settings">← Settings</a></p>
    <h1>Name and languages</h1>
    <p class="muted">Visitors see a change as soon as you save. Colours, logo and opening hours are under
      <a routerLink="/edit">Edit my website</a>.</p>
    @if (edit.form(); as form) {
      <form class="stack" (submit)="$event.preventDefault(); save(form)">
        <pw-languages-field [chosen]="form.locales" (changed)="edit.change(withLocales(form, $event))" />
        @if (added().length) {
          <p class="muted">{{ names(added()) }} starts empty: your pages, posts and menu need their words in it.</p>
        }
        @if (removed().length) {
          <p><strong>When you save, visitors no longer see {{ names(removed()) }}.</strong> Its addresses answer “not found”, and
            a post written only in it is not shown. Nothing is deleted: turn it on again and all of it is back.</p>
        }
        <p class="muted">The address and phone show next to contact forms, and at the bottom of the website if its look has a
          place for them. @if (form.locales.length > 1) { Leave a slogan, address or phone empty to show the one in the main language. }</p>
        @for (locale of form.locales; track locale) {
          <section class="card stack" [attr.aria-label]="name(locale)">
            <h2>{{ name(locale) }}</h2>
            @for (text of texts; track text.key) {
              <pw-text-field [label]="text.label" [max]="text.max" [lang]="locale" [dir]="dir(locale)"
                [value]="form.texts[placeOf(locale, text.key)] ?? ''" [problem]="edit.problems()[placeOf(locale, text.key)] ?? ''"
                (changed)="type(form, placeOf(locale, text.key), $event)" />
            }
          </section>
        }
        <button type="submit" [disabled]="edit.busy() || !unsaved()">Save</button>
      </form>
    } @else if (!edit.error()) {
      <p class="muted">Loading…</p>
    }
    @if (edit.notice()) { <p role="status" class="ok">{{ edit.notice() }}</p> }
    @if (edit.error()) { <p role="alert" class="error">{{ edit.error() }}</p> }
  `,
})
export class SiteDetails implements HoldsWork {
  protected readonly edit = new SettingsEditor<SiteForm>(inject(Api), {
    ...{ fill: siteForm, isChanged, onTopOf, input: siteInput, problems: siteProblems },
  });
  private readonly site = inject(Site);
  protected readonly texts = SITE_TEXTS;
  protected readonly placeOf = placeOf;
  protected readonly withLocales = withLocales;
  protected readonly name = (locale: Locale) => localeName(locale);
  protected readonly dir = dirOf;
  readonly unsaved = this.edit.unsaved;
  private readonly stored = computed(() => this.edit.stored()?.locales ?? []);
  private readonly chosen = computed(() => this.edit.form()?.locales ?? []);
  protected readonly added = computed(() => this.chosen().filter((l) => !this.stored().includes(l)));
  protected readonly removed = computed(() => this.stored().filter((l) => !this.chosen().includes(l)));

  constructor() {
    void this.edit.load();
  }

  protected names(locales: readonly Locale[]): string {
    return locales.map(this.name).join(", ");
  }

  protected type(form: SiteForm, place: string, words: string): void {
    this.edit.change({ ...form, texts: { ...form.texts, [place]: words } });
  }

  protected save(form: SiteForm): void {
    const missing = missingNames(form);
    if (missing.length === 0) void this.edit.save().then(() => this.site.load());
    else this.edit.refuse(Object.fromEntries(missing.map((place) => [place, "Give your website a name."])));
  }
}
