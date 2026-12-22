import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import type { BlockEnvelope, Locale, SiteChange } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { changeSite, type PagePart, pageKey, readPagePart, type SiteDraft } from "../pages/pages.api";
import { hideChange, moveChange, sectionName, sectionsIn } from "./sections";

/** A change of the preview for the screen to run, and what to say after it. */
export type PreviewChange = { call: () => Promise<unknown>; done: string };

/** The sections of the page on show, in one language: hide, move or remove one. */
@Component({
  selector: "pw-page-sections",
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
      <h2 id="sections-title">Sections of this page</h2>
      @if (error()) {
        <p role="alert" class="error">{{ error() }}</p>
      } @else if (part()) {
        <ol>
          @for (s of sections(); track s.id; let i = $index; let first = $first; let last = $last) {
            <li [attr.aria-label]="name(s)">
              <span dir="auto">{{ name(s) }}</span>
              @if (s.hidden) { <span class="muted">Hidden</span> }
              <div class="row">
                <button type="button" class="secondary" [disabled]="busy()" (click)="hide(s)">{{ s.hidden ? "Show to visitors" : "Hide" }}</button>
                <button type="button" class="secondary" [disabled]="busy() || first" (click)="move(i, i - 1)">Move up</button>
                <button type="button" class="secondary" [disabled]="busy() || last" (click)="move(i, i + 1)">Move down</button>
                <button type="button" class="secondary" [disabled]="busy()" (click)="remove(s)">Remove</button>
              </div>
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
  readonly changed = output<PreviewChange>();
  protected readonly part = signal<PagePart | null>(null);
  protected readonly error = signal("");
  protected readonly sections = computed(() =>
    sectionsIn(this.part()?.data.translations ?? [], this.locale()),
  );
  protected readonly name = sectionName;
  protected readonly language = (locale: string) => localeName(locale);

  constructor() {
    effect(() => {
      void this.read(this.page(), this.draft());
    });
  }

  protected hide(s: BlockEnvelope): void {
    const at = { page: this.page(), section: s.id };
    this.send(
      hideChange(at, !s.hidden),
      s.hidden ? "Visitors will see the section." : "The section is hidden.",
    );
  }

  protected move(from: number, to: number): void {
    this.send(moveChange(this.page(), this.sections(), from, to), "The section is moved.");
  }

  protected remove(s: BlockEnvelope): void {
    this.send({ op: "remove_section", page: this.page(), section: s.id }, "Removed. Undo brings it back.");
  }

  private send(change: SiteChange, done: string): void {
    const seen = { [pageKey(this.page())]: this.part()?.rev ?? "" };
    this.changed.emit({ call: () => changeSite(this.api, [change], seen), done });
  }

  private async read(page: string, draft: SiteDraft): Promise<void> {
    const current = () => page === this.page() && draft === this.draft();
    try {
      const part = await readPagePart(this.api, page);
      if (!current()) return;
      this.part.set(part);
      this.error.set("");
    } catch (err) {
      if (current()) this.error.set(errorMessage(err, "Could not load the sections."));
    }
  }
}
