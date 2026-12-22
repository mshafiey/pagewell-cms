import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from "@angular/core";
import type { Locale, Page, SiteDraftPart } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { readLocales } from "../core/site-locales";
import { applyPreview, newestStep, readSiteDraft, type SiteDraft } from "../pages/pages.api";
import { PageSections, type PreviewChange } from "./page-sections";
import { PreviewFrame } from "./preview-frame";
import { type PageInLanguage, SiteCheck } from "./site-check";
import { nextRedo, pageChoices, pageOf, partLabel, stepLabel } from "./site-parts";
import { goBack, keepMine, readLivePages, readPreview, redoStep, throwAway, undoStep } from "./website.api";

const STATE = { new: "New", changed: "Changed", removed: "Removed" };

/**
 * "Edit my website": the site as it will look, and every change that waits. The AI (and the page screen)
 * change this preview only; here a person looks at it, takes changes back, and makes them live.
 */
@Component({
  selector: "pw-website",
  imports: [PageSections, PreviewFrame, SiteCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      margin-block-end: 1.5rem;
    }
    h2 {
      font-size: 1.1rem;
      margin-block: 0;
    }
    ul {
      list-style: none;
      padding-inline-start: 0;
    }
    li {
      padding-block: 0.5rem;
      border-block-end: 1px solid var(--border);
    }
    .state {
      margin-inline-start: 0.5rem;
    }
  `,
  template: `
    <h1>Edit my website</h1>
    <p class="muted">This is a test preview. Visitors see a change only after you press Apply. Ask your connected AI assistant to change something, then check it here.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    @if (draft(); as d) {
      <section class="card stack" aria-labelledby="changes-title">
        <h2 id="changes-title">What changed</h2>
        <ul>
          @for (part of d.parts; track part.key) {
            <li [attr.aria-label]="label(part)">
              <span dir="auto">{{ label(part) }}</span> <span class="muted state">{{ state[part.state] }}</span>
              @if (part.liveChanged) {
                <p class="error">Somebody changed this on the live website after your change began. Keep your change, or throw it away.</p>
              }
              <div class="row">
                @if (pageOf(part); as id) {
                  <button type="button" class="secondary" (click)="show(id)">Show</button>
                }
                @if (part.liveChanged && d.canApply) {
                  <button type="button" class="secondary" [disabled]="busy()" (click)="keep(part.key)">Keep my change</button>
                }
                <button type="button" class="secondary" [disabled]="busy()" (click)="drop(part.key)">Throw away</button>
              </div>
            </li>
          } @empty {
            <li class="muted">Nothing. The preview shows your live website.</li>
          }
        </ul>
        <div class="row">
          @if (undoable(); as step) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="undo(step.id)">Undo</button>
          }
          @if (redoable(); as step) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="redo(step.id)">Redo</button>
          }
          @if (d.parts.length > 1) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="drop()">Throw away all</button>
          }
          @if (d.parts.length && d.canApply && undoable(); as step) {
            <button type="button" [disabled]="busy()" (click)="apply(step.id)">Apply</button>
          }
        </div>
        @if (undoable(); as step) { <p class="muted">Last change: <span dir="auto">{{ stepLabel(step) }}</span></p> }
        @if (d.parts.length && !d.canApply) { <p class="muted">An owner or admin applies the changes.</p> }
      </section>

      <pw-site-check [draft]="d" [pages]="pages()" (show)="showPage($event)" />

      <section class="stack" aria-label="Preview">
        <div class="row">
          <label>Page
            <select [value]="page()" (change)="show($any($event.target).value)">
              @for (choice of choices(); track choice.id) {
                <option [value]="choice.id" [selected]="choice.id === page()">{{ choice.name }}</option>
              }
            </select>
          </label>
          <label>Language
            <select (change)="showIn($any($event.target).value)">
              @for (l of locales(); track l) { <option [value]="l" [selected]="l === locale()">{{ name(l) }}</option> }
            </select>
          </label>
          <label><input type="checkbox" [checked]="phone()" (change)="phone.set($any($event.target).checked)" /> Phone size</label>
        </div>
        @if (previewError()) { <p role="alert" class="error">{{ previewError() }}</p> }
        <pw-preview-frame [html]="html()" [phone]="phone()" />
      </section>

      @if (shown(); as id) {
        <pw-page-sections [page]="id" [locale]="locale()!" [draft]="d" [busy]="busy()" (changed)="change($event)" />
      }

      @if (d.canApply && d.applied.length) {
        <section class="card stack" aria-labelledby="back-title">
          <h2 id="back-title">Go back</h2>
          <p class="muted">Brings the website as it was before an Apply into the preview. Nothing goes live until you apply it.</p>
          <ul>
            @for (one of d.applied; track one.id) {
              <li>Applied {{ when(one.createdAt) }}
                <button type="button" class="secondary" [disabled]="busy()" (click)="back(one.id)">Go back to before this</button>
              </li>
            }
          </ul>
        </section>
      }
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class Website implements OnInit {
  private readonly api = inject(Api);
  protected readonly state = STATE;
  protected readonly draft = signal<SiteDraft | null>(null);
  protected readonly locales = signal<Locale[]>([]);
  protected readonly locale = signal<Locale | null>(null);
  protected readonly page = signal("front");
  /** The page the preview drew; null for a front page that is not a page of its own. */
  protected readonly shown = signal<string | null>(null);
  protected readonly phone = signal(false);
  protected readonly html = signal("");
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly previewError = signal("");
  protected readonly pages = signal<Page[]>([]);
  /** Counts the previews asked for, so a slow old answer never covers a newer one. */
  private asked = 0;

  protected readonly undoable = computed(() => newestStep(this.draft() ?? { steps: [] }));
  protected readonly redoable = computed(() => nextRedo(this.draft()?.steps ?? []));
  protected readonly choices = computed(() =>
    pageChoices(this.pages(), this.draft()?.parts ?? [], this.locale() ?? ""),
  );
  protected readonly label = (part: SiteDraftPart) => partLabel(part, this.locale() ?? "");
  protected readonly pageOf = pageOf;
  protected readonly stepLabel = stepLabel;
  protected readonly name = (locale: string) => localeName(locale);
  protected readonly when = (iso: string) => new Date(iso).toLocaleString(document.documentElement.lang);

  async ngOnInit(): Promise<void> {
    try {
      const locales = await readLocales(this.api);
      this.locales.set(locales);
      this.locale.set(locales[0] ?? null);
      await this.load();
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load the preview."));
    }
  }

  protected show(page: string): void {
    this.page.set(page);
    void this.draw();
  }

  protected showIn(locale: Locale): void {
    this.locale.set(locale);
    void this.draw();
  }

  protected showPage({ page, locale }: PageInLanguage): void {
    this.page.set(page);
    this.showIn(locale);
  }

  protected change({ call, done }: PreviewChange): Promise<void> {
    return this.run(call, done, "Could not change the section.");
  }

  protected undo(step: string): Promise<void> {
    return this.run(() => undoStep(this.api, step), "Taken back.", "Could not undo.");
  }

  protected redo(step: string): Promise<void> {
    return this.run(() => redoStep(this.api, step), "Done again.", "Could not redo.");
  }

  protected drop(key?: string): Promise<void> {
    return this.run(
      () => throwAway(this.api, key),
      "Thrown away. Undo brings it back.",
      "Could not throw it away.",
    );
  }

  protected keep(key: string): Promise<void> {
    return this.run(() => keepMine(this.api, key), "Your change is kept.", "Could not keep the change.");
  }

  protected apply(step: string): Promise<void> {
    return this.run(
      () => applyPreview(this.api, step),
      "The changes are live.",
      "Could not apply the changes.",
    );
  }

  protected back(applied: string): Promise<void> {
    return this.run(
      () => goBack(this.api, applied),
      "The older website is in the preview. Look at it, then apply it.",
      "Could not go back.",
    );
  }

  /** After every answer, a refusal too, the screen shows what the server holds now. */
  private async run(call: () => Promise<unknown>, done: string, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await call();
      this.notice.set(done);
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    }
    try {
      await this.load();
    } catch {
      this.error.update((error) => error || "Could not load the preview again. Reload this screen.");
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    const [draft, pages] = await Promise.all([readSiteDraft(this.api), readLivePages(this.api)]);
    this.draft.set(draft);
    this.pages.set(pages);
    // The page on show may be gone now: a new one thrown away, or one the change removes.
    if (!this.choices().some((c) => c.id === this.page())) this.page.set("front");
    await this.draw();
  }

  private async draw(): Promise<void> {
    const locale = this.locale();
    if (!locale) return;
    this.asked += 1;
    const mine = this.asked;
    try {
      const { html, page } = await readPreview(this.api, this.page(), locale);
      if (mine !== this.asked) return;
      this.shown.set(page === "front" ? null : page);
      this.html.set(html);
      this.previewError.set("");
    } catch (err) {
      if (mine !== this.asked) return;
      // Never the old picture next to the new list of changes.
      this.html.set("");
      this.previewError.set(errorMessage(err, "Could not draw this page."));
    }
  }
}
