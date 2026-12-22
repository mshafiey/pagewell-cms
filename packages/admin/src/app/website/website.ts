import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from "@angular/core";
import type { Locale, Page } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { readLocales } from "../core/site-locales";
import type { HoldsWork } from "../core/unsaved.guard";
import { readSiteDraft, type SiteDraft } from "../pages/pages.api";
import { PageSections } from "./page-sections";
import { PreviewFrame } from "./preview-frame";
import { SiteChanges } from "./site-changes";
import { type PageInLanguage, SiteCheck } from "./site-check";
import { pageChoices } from "./site-parts";
import { goBack, type PreviewChange, readLivePages, readPreview } from "./website.api";

/**
 * "Edit my website": the site as it will look, and every change that waits. The AI (and the page screen)
 * change this preview only; here a person looks at it, takes changes back, and makes them live.
 */
@Component({
  selector: "pw-website",
  imports: [PageSections, PreviewFrame, SiteChanges, SiteCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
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
  `,
  template: `
    <h1>Edit my website</h1>
    <p class="muted">This is a test preview. Visitors see a change only after you press Apply. Ask your connected AI assistant to change something, then check it here.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    @if (draft(); as d) {
      <pw-site-changes [attr.inert]="waiting()" [draft]="d" [locale]="locale() ?? ''" [busy]="busy()" (changed)="run($event)" (show)="show($event)" />
      <pw-site-check [attr.inert]="waiting()" [draft]="d" [pages]="pages()" (show)="showPage($event)" />

      <section class="stack" aria-label="Preview">
        <div class="row" [attr.inert]="waiting()">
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
        <pw-page-sections [page]="id" [locale]="locale()!" [draft]="d" [busy]="busy()" [(unsaved)]="unsaved" (changed)="run($event)" />
      }

      @if (d.canApply && d.applied.length) {
        <section class="card stack" aria-labelledby="back-title" [attr.inert]="waiting()">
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
export class Website implements OnInit, HoldsWork {
  private readonly api = inject(Api);
  protected readonly draft = signal<SiteDraft | null>(null);
  protected readonly locales = signal<Locale[]>([]);
  protected readonly locale = signal<Locale | null>(null);
  protected readonly page = signal("front");
  /** The page the preview drew; null while another one loads, and for a front page that is not a page of its own. */
  protected readonly shown = signal<string | null>(null);
  protected readonly phone = signal(false);
  /** A section holds words nobody saved: the rest of the screen waits, or it would reload over them. */
  readonly unsaved = signal(false);
  protected readonly waiting = computed(() => (this.unsaved() ? "" : null));
  protected readonly html = signal("");
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly previewError = signal("");
  protected readonly pages = signal<Page[]>([]);
  /** Counts the previews asked for, so a slow old answer never covers a newer one. */
  private asked = 0;

  protected readonly choices = computed(() =>
    pageChoices(this.pages(), this.draft()?.parts ?? [], this.locale() ?? ""),
  );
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
    this.choose(page);
    void this.draw();
  }

  protected showIn(locale: Locale): void {
    this.choose(this.page(), locale);
    void this.draw();
  }

  protected showPage({ page, locale }: PageInLanguage): void {
    this.choose(page, locale);
    void this.draw();
  }

  /** The sections go until the preview is drawn, so nobody changes a page or language that is not on show. */
  private choose(page: string, locale = this.locale()): void {
    this.shown.set(null);
    this.page.set(page);
    this.locale.set(locale);
  }

  protected back(applied: string): Promise<void> {
    return this.run({
      call: () => goBack(this.api, applied),
      done: "The older website is in the preview. Look at it, then apply it.",
      failure: "Could not go back.",
    });
  }

  /** After every answer, a refusal too, the screen shows what the server holds now. */
  protected async run({ call, done, failure }: PreviewChange): Promise<void> {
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
    if (!this.choices().some((c) => c.id === this.page())) this.choose("front");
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
      // Never the old picture or its sections next to the new list of changes.
      this.html.set("");
      this.shown.set(null);
      this.previewError.set(errorMessage(err, "Could not draw this page."));
    }
  }
}
