import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from "@angular/core";
import { dirOf } from "@pagewell/i18n";
import type { Category, Locale } from "@pagewell/schemas";
import { Api, ApiError } from "../core/api";
import { Attempt } from "../core/attempt";
import { localeName } from "../core/locale-name";
import { TextField } from "../forms/text-field";
import { categoryChoices } from "../posts/topic-names";
import { isChanged, missingIn, placeOf, refusedIn, type TermForm, termForm, termInput } from "./term-form";
import { type Kind, possibleParents, saveTerm, type Term } from "./topics.api";

/** A tag's address is made from its name and never shown, so a clash of addresses is one of names. */
const TAKEN = "There is a tag with this name, or one too much like it.";
const CHANGED =
  "Not saved: somebody changed this while you were working. Save again to put yours in place of theirs, or cancel to keep theirs.";

const parentOf = (term: Term | null) => (term && "parentId" in term ? term.parentId : null);

/** The form of one category or tag, new or stored: its words per language and, for a category, the one above it. */
@Component({
  selector: "pw-term-edit",
  imports: [TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <form class="card stack" [attr.aria-label]="title()" (submit)="$event.preventDefault(); save()">
      <h2>{{ title() }}</h2>
      @for (locale of locales(); track locale; let main = $first) {
        <fieldset class="stack">
          <legend>{{ name(locale) }}{{ main ? "" : " (you can leave it empty)" }}</legend>
          <pw-text-field label="Name" [max]="80" [lang]="locale" [dir]="dir(locale)" [value]="form()[placeOf(locale, 'name')] ?? ''"
            [problem]="problems()[placeOf(locale, 'name')] ?? ''" (changed)="type(placeOf(locale, 'name'), $event)" />
          @if (kind() === "category") {
          <pw-text-field label="Last part of its address" [max]="100" [lang]="locale" [dir]="dir(locale)"
            [hint]="term() ? 'Links to the old address stop working when you change it.' : 'Left empty, it is made from the name.'"
            [value]="form()[placeOf(locale, 'slug')] ?? ''" [problem]="problems()[placeOf(locale, 'slug')] ?? ''"
            (changed)="type(placeOf(locale, 'slug'), $event)" />
            <pw-text-field label="What it is about (you can leave it empty)" [max]="300" [lang]="locale" [dir]="dir(locale)"
              [value]="form()[placeOf(locale, 'description')] ?? ''" [problem]="problems()[placeOf(locale, 'description')] ?? ''"
              (changed)="type(placeOf(locale, 'description'), $event)" />
          }
        </fieldset>
      }
      @if (kind() === "category" && parents().length) {
        <label class="field">Under
          <select (change)="chosenParent.set($any($event.target).value || null)">
            <option value="" [selected]="parentId() === null">No other category</option>
            @for (p of parents(); track p.id) { <option [value]="p.id" [selected]="p.id === parentId()">{{ p.name }}</option> }
          </select>
        </label>
      }
      <div class="row">
        <button type="submit" [disabled]="attempt.busy()">Save the {{ kind() }}</button>
        <button type="button" class="secondary" (click)="cancelled.emit()">Cancel</button>
      </div>
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </form>
  `,
})
export class TermEdit {
  private readonly api = inject(Api);
  readonly kind = input.required<Kind>();
  /** The stored one; null = a new one. */
  readonly term = input.required<Term | null>();
  readonly categories = input.required<readonly Category[]>();
  /** The site's languages, the main one first. */
  readonly locales = input.required<readonly Locale[]>();
  readonly saved = output<string>();
  readonly cancelled = output();
  /** Somebody else changed the stored one: the lists around this form are old. */
  readonly outdated = output();
  /** The stored one as this person last heard of it. */
  private readonly seen = linkedSignal(() => this.term());
  private readonly stored = computed(() => termForm(this.seen()?.translations ?? []));
  private readonly storedParent = computed(() => parentOf(this.seen()));
  protected readonly form = linkedSignal(() => termForm(this.term()?.translations ?? []));
  protected readonly chosenParent = linkedSignal(() => parentOf(this.term()));
  protected readonly problems = signal<TermForm>({});
  protected readonly attempt = new Attempt();
  protected readonly title = computed(() => `${this.term() ? "Change the" : "New"} ${this.kind()}`);
  protected readonly parents = computed(() =>
    categoryChoices(this.categories(), this.locales()[0] as Locale).filter((c) =>
      possibleParents(this.categories(), this.term()?.id ?? null).some((p) => p.id === c.id),
    ),
  );
  /** None when the chosen one was deleted meanwhile. */
  protected readonly parentId = computed(
    () => this.parents().find((p) => p.id === this.chosenParent())?.id ?? null,
  );
  readonly unsaved = computed(
    () => isChanged(this.stored(), this.form()) || this.parentId() !== this.storedParent(),
  );
  protected readonly placeOf = placeOf;
  protected readonly dir = dirOf;
  protected readonly name = (locale: string) => localeName(locale);

  protected type(place: string, words: string): void {
    this.form.update((form) => ({ ...form, [place]: words }));
  }

  protected async save(): Promise<void> {
    this.problems.set(missingIn(this.form(), this.locales()));
    this.attempt.error.set("");
    if (Object.keys(this.problems()).length > 0) return;
    const translations = termInput(this.form(), this.locales(), this.seen()?.translations);
    const parent = this.kind() === "category" ? { parentId: this.parentId() } : {};
    await this.attempt.run(
      async () => {
        const theirs = await saveTerm(this.api, this.kind(), this.seen(), { translations, ...parent });
        if (!theirs) return this.saved.emit(translations[0]?.name ?? "");
        this.seen.set(theirs);
        this.attempt.error.set(CHANGED);
        this.outdated.emit();
      },
      "Could not save. Try again.",
      (err) => {
        this.problems.set(refusedIn(err, translations));
        const taken = this.kind() === "tag" && err instanceof ApiError && err.status === 409;
        if (taken) this.attempt.error.set(TAKEN);
      },
    );
  }
}
