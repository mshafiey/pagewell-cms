import { ChangeDetectionStrategy, Component, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { Locale, TermTranslation } from "@pagewell/schemas";
import { LOCALE_LABELS } from "../../shared/content";
import { siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { Control, FormField } from "../../shared/ui/form-field";
import { addressAfterRename, draftToTranslations, type TermDraft } from "./term-draft";

/** Name + web address per language. Emits the checked translations. */
@Component({
  selector: "pw-term-form",
  imports: [FormsModule, Button, Control, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="space-y-3 rounded-xl border border-primary/40 bg-surface p-4 shadow-sm sm:p-5" (ngSubmit)="submit()">
      <h2 class="font-semibold">{{ heading() }}</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        @for (l of locales(); track l) {
          <fieldset class="space-y-2">
            <legend class="text-sm font-medium text-fg-muted">{{ labels[l] }}</legend>
            <pw-form-field label="Name" [required]="l === locales()[0]" [error]="errors()[l + '.name']">
              <input pwInput [name]="l + 'name'" dir="auto" [ngModel]="draft()[l].name" (ngModelChange)="setName(l, $event)" />
            </pw-form-field>
            <pw-form-field label="Web address" hint="Made from the name. Change it only if you want to." [error]="errors()[l + '.slug']">
              <input pwInput dir="auto" [name]="l + 'slug'" [ngModel]="draft()[l].slug" (ngModelChange)="setSlug(l, $event)" />
            </pw-form-field>
          </fieldset>
        }
      </div>
      <ng-content />
      <div class="flex gap-2">
        <button pwButton type="submit" [busy]="busy()">Save</button>
        <button pwButton type="button" variant="secondary" (click)="cancelled.emit()">Cancel</button>
      </div>
    </form>
  `,
})
export class TermForm {
  readonly heading = input("");
  readonly busy = input(false);
  readonly initial = input.required<TermDraft>();
  readonly saved = output<TermTranslation[]>();
  readonly cancelled = output();
  /** The site's languages, main one first: only its name is required. */
  protected readonly locales = siteLocales;
  protected readonly labels = LOCALE_LABELS;
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly draftState = signal<TermDraft | null>(null);
  protected draft = () => this.draftState() ?? this.initial();

  protected setName(l: Locale, name: string): void {
    const cur = this.draft()[l];
    const slug = addressAfterRename(this.initial()[l].slug, cur, name, l);
    this.draftState.set({ ...this.draft(), [l]: { name, slug } });
  }

  protected setSlug(l: Locale, slug: string): void {
    this.draftState.set({ ...this.draft(), [l]: { ...this.draft()[l], slug } });
  }

  protected submit(): void {
    const r = draftToTranslations(this.draft());
    this.errors.set(r.errors);
    if (Object.keys(r.errors).length === 0) this.saved.emit(r.value);
  }
}
