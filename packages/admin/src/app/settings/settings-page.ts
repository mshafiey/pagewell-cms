import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { dirOf } from "@pagewell/i18n";
import type { Locale } from "@pagewell/schemas";
import { Api } from "../core/api";
import { localeName } from "../core/locale-name";
import { Site } from "../core/site";
import type { HoldsWork } from "../core/unsaved.guard";
import { Button } from "../shared/ui/button";
import { Card } from "../shared/ui/card";
import { Control, FormField } from "../shared/ui/form-field";
import { PageHeader } from "../shared/ui/page-header";
import { ALL_LOCALES, withLanguage, withMain } from "../site-setup/languages";
import { ExportSite } from "./export-site";
import { SettingsEditor } from "./settings-editor";
import {
  isChanged,
  missingNames,
  namesForm,
  namesInput,
  onTopOf,
  placeOf,
  SITE_NAME_MAX,
  SITE_TEXTS,
  type SiteForm,
  siteProblems,
  textsForm,
  textsInput,
  withLocales,
} from "./site-form";

/** "Site and languages": the name and languages, the site texts, and the export. Changes are live at once. */
@Component({
  selector: "pw-settings-page",
  imports: [FormsModule, RouterLink, Button, Card, Control, ExportSite, FormField, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "pw-kit block", "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  template: `
    <a routerLink="/settings" class="mb-2 inline-block text-sm text-primary underline">← Settings</a>
    <pw-page-header title="Site and languages" description="Your site name, languages and export." />
    @if (error(); as err) { <p role="alert" class="mb-3 text-danger">{{ err }}</p> }
    @if (notice(); as n) { <p role="status" class="mb-3 rounded-lg bg-success-soft p-3 text-sm text-success-soft-fg">{{ n }}</p> }
    @if (names.form(); as form) {
      <div class="grid items-start gap-4 lg:grid-cols-2">
        <section pwPanel aria-labelledby="st-id">
          <h2 id="st-id" class="mb-3 flex items-center gap-2 font-semibold">Site identity and languages</h2>
          <form class="grid items-end gap-3 sm:grid-cols-2" (ngSubmit)="saveNames()">
            <fieldset class="sm:col-span-2">
              <legend class="mb-1 text-sm font-medium">Languages of the website</legend>
              <div class="flex flex-wrap gap-x-6">
                @for (loc of locales; track loc) {
                  <label class="flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" class="size-5" [name]="'lang' + loc" [checked]="form.locales.includes(loc)" [disabled]="form.locales.length === 1 && form.locales[0] === loc" (change)="toggle(loc, $any($event.target).checked)" />
                    {{ name(loc) }}
                  </label>
                }
              </div>
              <p class="text-sm text-fg-muted">Visitors no longer see a language you turn off. Its pages and posts are kept: turn it on again and they are back.</p>
            </fieldset>
            @for (loc of form.locales; track loc) {
              <pw-form-field [label]="'Site name in ' + name(loc)" [error]="names.problems()[placeOf(loc, 'name')] ?? ''">
                <input pwInput [dir]="dir(loc)" [lang]="loc" [name]="'name' + loc" [attr.maxlength]="nameMax" [ngModel]="form.texts[placeOf(loc, 'name')] ?? ''" (ngModelChange)="type(names, placeOf(loc, 'name'), $event)" />
              </pw-form-field>
            }
            <pw-form-field label="Default language">
              <select pwSelect name="default" [ngModel]="form.locales[0]" (ngModelChange)="setMain($event)">
                @for (loc of form.locales; track loc) { <option [value]="loc">{{ name(loc) }}</option> }
              </select>
            </pw-form-field>
            <button pwButton type="submit" class="sm:justify-self-start" [busy]="names.busy()">Save</button>
          </form>
        </section>
        @if (texts.form(); as textForm) {
          <section pwPanel aria-labelledby="st-texts">
            <h2 id="st-texts" class="mb-1 font-semibold">Site texts</h2>
            <p class="mb-3 text-sm text-fg-muted">Change it once and it changes everywhere it is shown. A section with its own text keeps that text.</p>
            <form class="grid items-end gap-3 sm:grid-cols-2" (ngSubmit)="saveTexts()">
              @for (loc of textForm.locales; track loc) {
                @for (f of textFields; track f.key) {
                  <pw-form-field [label]="f.label + ' in ' + name(loc)" [hint]="f.hint" [error]="texts.problems()[placeOf(loc, f.key)] ?? ''">
                    <input pwInput [dir]="dir(loc)" [lang]="loc" [name]="f.key + loc" [attr.maxlength]="f.max" [ngModel]="textForm.texts[placeOf(loc, f.key)] ?? ''" (ngModelChange)="type(texts, placeOf(loc, f.key), $event)" />
                  </pw-form-field>
                }
              }
              <button pwButton type="submit" class="sm:justify-self-start" [busy]="texts.busy()">Save site texts</button>
            </form>
          </section>
        }
        <section pwPanel aria-labelledby="st-design">
          <h2 id="st-design" class="mb-1 font-semibold">Colours, fonts and logo</h2>
          <p class="mb-3 text-sm text-fg-muted">All in one place, with your site shown as you change it.</p>
          <a pwButton variant="secondary" routerLink="/edit">Edit my website</a>
        </section>
        <section pwPanel class="lg:col-span-2" aria-labelledby="st-export"><pw-export-site /></section>
      </div>
    }
  `,
})
export class SettingsPage implements HoldsWork {
  private readonly api = inject(Api);
  private readonly site = inject(Site);
  protected readonly names = new SettingsEditor<SiteForm>(this.api, {
    ...{ fill: namesForm, isChanged, onTopOf, input: namesInput, problems: siteProblems },
  });
  protected readonly texts = new SettingsEditor<SiteForm>(this.api, {
    ...{ fill: textsForm, isChanged, onTopOf, input: textsInput, problems: siteProblems },
  });
  protected readonly locales = ALL_LOCALES;
  protected readonly textFields = SITE_TEXTS;
  protected readonly nameMax = SITE_NAME_MAX;
  protected readonly placeOf = placeOf;
  protected readonly name = (locale: Locale) => localeName(locale);
  protected readonly dir = dirOf;
  protected readonly error = computed(() => this.names.error() || this.texts.error());
  protected readonly notice = computed(() => this.names.notice() || this.texts.notice());

  constructor() {
    void this.names.load();
    void this.texts.load();
  }

  unsaved(): boolean {
    return this.names.unsaved() || this.texts.unsaved();
  }

  protected toggle(locale: Locale, on: boolean): void {
    this.names.change((form) => withLocales(form, withLanguage(form.locales, locale, on)));
  }

  protected setMain(locale: Locale): void {
    this.names.change((form) => ({ ...form, locales: withMain(form.locales, locale) }));
  }

  protected type(editor: SettingsEditor<SiteForm>, place: string, words: string): void {
    editor.change((form) => ({ ...form, texts: { ...form.texts, [place]: words } }));
  }

  protected async saveNames(): Promise<void> {
    this.texts.clear();
    const form = this.names.form();
    const missing = form ? missingNames(form) : [];
    if (missing.length > 0)
      return this.names.refuse(Object.fromEntries(missing.map((p) => [p, "Give your website a name."])));
    await this.names.save();
    // The texts card has one field per language, and the menu shows the name.
    if (this.names.notice()) await Promise.all([this.texts.readAgain(), this.site.load()]);
  }

  protected saveTexts(): Promise<void> {
    this.names.clear();
    return this.texts.save();
  }
}
