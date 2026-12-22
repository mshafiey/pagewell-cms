import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from "@angular/core";
import type { BlockEnvelope, Locale, SiteChange } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { changeSite, type PagePart, pageKey, readPagePart, type SiteDraft } from "../pages/pages.api";
import { SectionEdit } from "./section-edit";
import { fieldsOf, hideChange, languagesWith, moveChange, sectionName, sectionsIn } from "./sections";
import type { PreviewChange } from "./website.api";

/** The sections of the page on show, in one language: change the words, hide, move or remove one (ADR 0074). */
@Component({
  selector: "pw-page-sections",
  imports: [SectionEdit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    h2 {
      font-size: 1.1rem;
      margin-block: 0;
    }
    ol {
      padding-inline-start: 1.5rem;
    }
    li {
      padding-block: 0.5rem;
      border-block-end: 1px solid var(--border);
    }
  `,
  template: `
    <section class="card stack" aria-labelledby="sections-title">
      <h2 id="sections-title" #title tabindex="-1">Sections of this page</h2>
      @if (error()) {
        <p role="alert" class="error">{{ error() }}</p>
      } @else if (part(); as p) {
        <ol>
          @for (s of sections(); track s.id; let i = $index; let first = $first; let last = $last) {
            <li [attr.aria-label]="name(s)">
              <span dir="auto">{{ name(s) }}</span>
              @if (s.hidden) { <span class="muted">Hidden from visitors</span> }
              @if (onlyIn([s.id]); as languages) { <span class="muted">Only in {{ languages }}</span> }
              @if (editing() === s.id) {
                <pw-section-edit [attr.inert]="locked() ? '' : null" [page]="page()" [locale]="locale()" [id]="s.id" [part]="p" (partChange)="newer($event)" [(unsaved)]="unsaved" (closed)="close($event)" />
              } @else {
                <div class="row">
                  @if (hasForm(s)) { <button type="button" class="secondary" [attr.aria-label]="'Change' + about(s, i)" [disabled]="waiting()" (click)="edit(s, $event)">Change</button> }
                  <button type="button" class="secondary" [attr.aria-label]="hideLabel(s) + about(s, i)" [disabled]="waiting()" (click)="hide(s, $event)">{{ hideLabel(s) }}</button>
                  <button type="button" class="secondary" [attr.aria-label]="'Move up' + about(s, i)" [disabled]="waiting() || first" (click)="move(i, i - 1, $event)">Move up</button>
                  <button type="button" class="secondary" [attr.aria-label]="'Move down' + about(s, i)" [disabled]="waiting() || last" (click)="move(i, i + 1, $event)">Move down</button>
                  <button type="button" class="secondary" [attr.aria-label]="'Remove' + about(s, i)" [disabled]="waiting()" (click)="remove(s, $event)">Remove</button>
                </div>
              }
            </li>
          } @empty {
            <li class="muted">No sections in {{ language(locale()) }}. Ask your AI assistant to write some.</li>
          }
        </ol>
      }
    </section>
  `,
})
export class PageSections {
  private readonly api = inject(Api);
  readonly page = input.required<string>();
  readonly locale = input.required<Locale>();
  /** The preview as the screen shows it; a new one is read again. */
  readonly draft = input.required<SiteDraft>();
  readonly busy = input.required<boolean>();
  readonly unsaved = model.required<boolean>();
  readonly changed = output<PreviewChange>();
  private readonly title = viewChild.required<ElementRef<HTMLElement>>("title");
  /** The last answer, and the preview it belongs to. */
  private readonly answer = signal<{ part: PagePart; draft: SiteDraft } | null>(null);
  /** Never the sections of the page before this one. */
  protected readonly part = computed(() => {
    const part = this.answer()?.part;
    return part?.key === pageKey(this.page()) ? part : null;
  });
  /** No button works until the sections are read again after a change. */
  protected readonly locked = computed(() => this.busy() || this.answer()?.draft !== this.draft());
  /** The id of the section whose form is open. */
  protected readonly editing = signal<string | null>(null);
  /** The buttons of the other sections wait for the form too. */
  protected readonly waiting = computed(() => this.locked() || this.editing() !== null);
  protected readonly error = signal("");
  private readonly translations = computed(() => this.part()?.data.translations ?? []);
  protected readonly sections = computed(() => sectionsIn(this.translations(), this.locale()));
  /** The button pressed last, and its section: it loses the focus while the buttons wait. */
  private pressed: { button: HTMLButtonElement; row: HTMLElement | null } | null = null;
  protected readonly name = sectionName;
  protected readonly language = (locale: string) => localeName(locale);
  protected readonly hideLabel = (s: BlockEnvelope) => (s.hidden ? "Show to visitors" : "Hide from visitors");
  protected readonly about = (s: BlockEnvelope, i: number) => `: section ${i + 1}, ${sectionName(s)}`;
  protected readonly hasForm = (s: BlockEnvelope) => !!fieldsOf(s.type)?.length;

  constructor() {
    effect(() => {
      this.editing.set(null); // The form belongs to one page and one state of the preview.
      void this.read(this.page(), this.draft());
    });
    afterRenderEffect(() => {
      if (!this.waiting()) this.focusAgain();
    });
  }

  /** The languages that have all these sections, in words; "" when that is every language of the page. */
  protected onlyIn(ids: string[]): string {
    const languages = languagesWith(this.translations(), ids);
    return languages.length === this.translations().length ? "" : languages.map(this.language).join(", ");
  }

  protected hide(s: BlockEnvelope, event: Event): void {
    const change = hideChange({ page: this.page(), section: s.id }, !s.hidden);
    this.send(change, s.hidden ? "Shown again" : "Hidden", [s.id], event);
  }

  protected move(from: number, to: number, event: Event): void {
    const change = moveChange(this.page(), this.sections(), from, to);
    const ids = change.after ? [change.section, change.after] : [change.section];
    this.send(change, "Moved", ids, event);
  }

  protected edit(s: BlockEnvelope, event: Event): void {
    this.press(event);
    this.editing.set(s.id);
  }

  /** The page changed while its form was open; the form goes on with the newer one. */
  protected newer(part: PagePart): void {
    this.answer.set({ part, draft: this.draft() });
  }

  /** The page may have changed also when this person cancels, so the screen reads it again. */
  protected close(saved: boolean): void {
    this.editing.set(null);
    this.unsaved.set(false);
    this.changed.emit({
      call: async () => {},
      done: saved ? "Saved to the preview. Visitors see this only after Apply." : "",
      failure: "",
    });
  }

  private press(event: Event): void {
    const button = event.currentTarget as HTMLButtonElement;
    this.pressed = { button, row: button.closest("li") };
  }

  protected remove(s: BlockEnvelope, event: Event): void {
    this.send({ op: "remove_section", page: this.page(), section: s.id }, "Removed", [s.id], event);
  }

  /** `ids`: the sections a language needs for the change to reach it. */
  private send(change: SiteChange, did: string, ids: string[], event: Event): void {
    this.press(event);
    const seen = { [pageKey(this.page())]: this.part()?.rev ?? "" };
    const languages = this.onlyIn(ids);
    this.changed.emit({
      call: () => changeSite(this.api, [change], seen),
      done: `${did}${languages && ` in ${languages}`}. Visitors see this only after Apply.`,
      failure: "Could not change the section.",
    });
  }

  /** Back to the pressed button, else to its section, else (removed) to the title. */
  private focusAgain(): void {
    const pressed = this.pressed;
    this.pressed = null;
    if (!pressed || document.activeElement !== document.body) return;
    const { button, row } = pressed;
    const usable = button.isConnected && !button.disabled;
    const next = usable ? button : row?.isConnected && row.querySelector<HTMLElement>("button:enabled");
    (next || this.title().nativeElement).focus();
  }

  private async read(page: string, draft: SiteDraft): Promise<void> {
    const current = () => page === this.page() && draft === this.draft();
    try {
      const part = await readPagePart(this.api, page);
      if (!current()) return;
      this.answer.set({ part, draft });
      this.error.set("");
    } catch (err) {
      if (current()) this.error.set(errorMessage(err, "Could not load the sections."));
    }
  }
}
