import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { dirOf } from "@pagewell/i18n";
import type { Locale } from "@pagewell/schemas";
import { Api, ApiError, errorMessage, problemLines } from "../core/api";
import { localeName } from "../core/locale-name";
import { clean, type Data, pathLabel } from "../forms/data-fields";
import { DataForm } from "../forms/data-form";
import { BOTH_SIDES, clashLine, onTopOf } from "../forms/on-top-of";
import { changeSite, type PagePart, pageKey, readPagePart } from "../pages/pages.api";
import { dataChanges, fieldsOf, languagesWith, sectionName, sectionsIn } from "./sections";

const NOT_SAVED =
  "Not saved yet: the page changed while you were writing. The form now shows the newest section with your words on top. Check it, then save again.";
const SAVED_MEANWHILE =
  "Saved, but not what you typed during the save, and the page changed again at the same moment.";

/**
 * One section of a page in one language, as a form. It saves into the site preview, as one step that Undo
 * takes back. When the page changed since it was read, nothing is saved: the form shows the newer section
 * with this person's words on top, to check and save again.
 */
@Component({
  selector: "pw-section-edit",
  imports: [DataForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (section(); as s) {
      <form class="stack" aria-label="Change the section" (submit)="$event.preventDefault(); save()">
        <h3 #top tabindex="-1" dir="auto">{{ title(s) }}</h3>
        @if (shared()) { <p class="muted">Words and entries, with the photos in them, change in {{ name(locale()) }} only. A photo, number or choice of the section itself that is the same in the other languages changes there too.</p> }
        @if (s.type.startsWith("list-")) { <p class="muted">Its rows are in a list of the website. Ask your AI assistant to change them.</p> }
        <div [attr.lang]="locale()" [attr.dir]="dir(locale())">
          <pw-data-form [fields]="fields()" [value]="data()" (changed)="change($event)" />
        </div>
        @if (error()) {
          <div role="alert" class="error">
            <p>{{ error() }}</p>
            @for (line of problems(); track line) { <p>{{ line }}</p> }
          </div>
        }
        <div class="row">
          <button type="submit" [disabled]="busy()">Save to the preview</button>
          <button type="button" class="secondary" [disabled]="busy()" (click)="closed.emit(saved)">Cancel</button>
        </div>
      </form>
    }
  `,
})
export class SectionEdit {
  private readonly api = inject(Api);
  readonly page = input.required<string>();
  readonly locale = input.required<Locale>();
  readonly id = input.required<string>();
  /** The page as it was read last. */
  readonly part = model.required<PagePart>();
  readonly unsaved = model.required<boolean>();
  /** Whether anything was saved. */
  readonly closed = output<boolean>();
  protected readonly busy = signal(false);
  protected readonly error = signal("");
  protected readonly problems = signal<string[]>([]);
  /** Whether a save went through while the form stayed open. */
  protected saved = false;
  private readonly top = viewChild<ElementRef<HTMLElement>>("top");
  private readonly typed = signal<Data | null>(null);

  protected readonly section = computed(() => this.find(this.part()));
  /** Whether other languages have this section too. */
  protected readonly shared = computed(
    () => languagesWith(this.part().data.translations, [this.id()]).length > 1,
  );
  protected readonly fields = computed(() => fieldsOf(this.section()?.type ?? "") ?? []);
  protected readonly data = computed<Data>(() => this.typed() ?? this.section()?.data ?? {});
  protected readonly title = sectionName;
  protected readonly name = (locale: string) => localeName(locale);
  protected readonly dir = dirOf;

  constructor() {
    // The button that opened the form is gone, so the keyboard goes on from here.
    afterNextRender(() => this.top()?.nativeElement.focus());
  }

  protected change(data: Data): void {
    this.typed.set(data);
    this.unsaved.set(true);
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    this.problems.set([]);
    try {
      await this.send(this.data());
    } catch (err) {
      this.error.set(errorMessage(err, "Could not save the section."));
      this.problems.set(
        problemLines(err, (path) => pathLabel(this.fields(), path.split(".data.")[1]?.split(".") ?? [])),
      );
    } finally {
      this.busy.set(false);
    }
  }

  private async send(sent: Data): Promise<void> {
    const { data, rev } = this.part();
    const at = { page: this.page(), section: this.id() };
    const changes = dataChanges(at, data.translations, this.locale(), this.section()?.data ?? {}, sent);
    try {
      if (changes.length > 0) await changeSite(this.api, changes, { [pageKey(at.page)]: rev });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && (await this.tookNewer(rev))) return;
      throw err;
    }
    if (this.data() === sent) {
      this.unsaved.set(false);
      this.closed.emit(this.saved || changes.length > 0);
      return;
    }
    // Words typed while the save ran stay in the form and still wait to be saved. The save dropped what was empty.
    this.saved = true;
    this.takeNewer(await readPagePart(this.api, at.page), clean(sent), SAVED_MEANWHILE);
  }

  /** True when the page did change since it was read, so nothing was saved. */
  private async tookNewer(rev: string): Promise<boolean> {
    const part = await readPagePart(this.api, this.page());
    if (part.rev === rev) return false;
    this.error.set(NOT_SAVED);
    this.takeNewer(part, this.section()?.data ?? {}, NOT_SAVED);
    return true;
  }

  /**
   * The form goes on with a newer page, with what this person changed since `before` on top. `what`: what
   * happened, said when both sides changed the same input.
   */
  private takeNewer(part: PagePart, before: Data, what: string): void {
    const newer = this.find(part);
    if (!newer) {
      this.error.set("Not saved: somebody removed this section. Your words are still here to copy.");
      return;
    }
    const { data, both } = onTopOf(newer.data, before, this.data());
    this.typed.set(data);
    this.part.set(part);
    if (both.length === 0) return;
    this.error.set(what + BOTH_SIDES);
    this.problems.set(both.map((clash) => clashLine(this.fields(), clash)));
  }

  private find(part: PagePart) {
    return sectionsIn(part.data.translations, this.locale()).find((s) => s.id === this.id());
  }
}
