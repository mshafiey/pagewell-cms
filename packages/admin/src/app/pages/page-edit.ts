import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
  signal,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Page } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { PreviewLinks } from "../preview-links/preview-links";
import { HomeChoice } from "./home-choice";
import { type PageWords, pageChanges, wordsOf } from "./page-changes";
import { PageState } from "./page-state";
import { applyPreview, changeSite, pageKey, previewState, readPage, readPagePart } from "./pages.api";

type Field = "title" | "slug" | "seoDescription";

/**
 * A page's title, address and search summary in each of its languages. Saving keeps the change in the
 * site preview (a draft): visitors see it only after "Make changes live". A page that is not live yet
 * can be shown to a guest with a preview link.
 */
@Component({
  selector: "pw-page-edit",
  imports: [RouterLink, PreviewLinks, HomeChoice, PageState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    fieldset {
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 1rem;
    }
  `,
  template: `
    <p><a routerLink="/pages">← Pages</a></p>
    <h1>Edit page</h1>
    @if (offline(); as page) {
      <p class="muted">This page is not live.</p>
      <pw-page-state [page]="page" (moved)="moved($event)" />
      @if (page.status === "draft" || page.status === "in_review") {
        <pw-preview-links [target]="{ kind: 'page', id: page.id }" [locales]="localesOf(page)" />
      }
    } @else if (words(); as words) {
      <form class="stack" (submit)="$event.preventDefault(); save()">
        @for (w of words; track w.locale; let i = $index) {
          <fieldset class="stack" [attr.lang]="w.locale">
            <legend>{{ name(w.locale) }}</legend>
            <label class="field">Title
              <input name="title-{{ i }}" [value]="w.title" (input)="set(i, 'title', $event)" />
            </label>
            <label class="field">Address
              <input name="slug-{{ i }}" dir="ltr" [value]="w.slug" (input)="set(i, 'slug', $event)" />
            </label>
            <label class="field">Summary for search engines
              <textarea name="seo-{{ i }}" rows="2" [value]="w.seoDescription ?? ''" (input)="set(i, 'seoDescription', $event)"></textarea>
            </label>
          </fieldset>
        }
        <div class="row">
          <button type="submit" [disabled]="busy()">Save draft</button>
          @if (canApply() && step()) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="makeLive()">Make changes live</button>
          }
        </div>
      </form>
      @if (page(); as page) {
        @if (step()) {
          <p>Changes of this page are not live yet. {{ canApply() ? "Make them live, or throw them away in “Edit my website”, before you use the buttons below." : "An owner or admin can make them live, or you throw them away in “Edit my website”, before you use the buttons below." }}</p>
        }
        <pw-page-state [page]="page" [waiting]="step() !== null" [unsaved]="unsaved()" (moved)="moved($event)" />
        <pw-home-choice [page]="page" [waiting]="step() !== null" (chosen)="readAgain()" />
      }
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class PageEdit implements OnInit {
  private readonly api = inject(Api);
  readonly id = input.required<string>();
  protected readonly words = signal<PageWords[] | null>(null);
  protected readonly page = signal<Page | null>(null);
  /** The page when it is not live: the site preview changes live pages only. */
  protected readonly offline = computed(() => (this.page()?.status === "published" ? null : this.page()));
  protected readonly unsaved = signal(false);
  protected readonly canApply = signal(false);
  /** The newest step of the preview this person saw; "Make changes live" applies up to it. */
  protected readonly step = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  private saved: PageWords[] = [];
  private seen: Record<string, string> = {};

  protected readonly name = (locale: string) => localeName(locale);
  protected readonly localesOf = (page: Page) => page.translations.map((t) => t.locale);

  ngOnInit(): void {
    void this.load();
  }

  protected set(index: number, field: Field, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.words.update((all) => all?.map((w, i) => (i === index ? { ...w, [field]: value } : w)) ?? null);
    this.unsaved.set(true);
  }

  protected async save(): Promise<void> {
    const changes = pageChanges(this.id(), this.saved, this.words() ?? []);
    if (changes.length === 0) return this.notice.set("Nothing changed.");
    const sent = this.words() ?? [];
    await this.run(async () => {
      const result = await changeSite(this.api, changes, this.seen);
      this.seen = result.seen;
      this.saved = sent;
      this.unsaved.set(this.words() !== sent);
      this.step.set(result.step);
      this.notice.set("Saved as a draft. Visitors see it after you make the changes live.");
    }, "Could not save the page.");
  }

  protected async makeLive(): Promise<void> {
    const step = this.step();
    if (!step) return;
    await this.run(async () => {
      await applyPreview(this.api, step);
      this.step.set(null);
      this.notice.set("The changes are live.");
      await this.readAgain();
    }, "Could not make the changes live.");
  }

  /** The live page changed by this person's own hand: the next save starts from it. */
  protected async readAgain(): Promise<void> {
    try {
      const [page, part] = await Promise.all([
        readPage(this.api, this.id()),
        readPagePart(this.api, this.id()),
      ]);
      this.page.set(page);
      this.seen = { [pageKey(this.id())]: part.rev };
    } catch {
      this.error.set("Reload this screen before you change the page again.");
    }
  }

  protected async moved(done: string): Promise<void> {
    this.notice.set(done);
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      const page = await readPage(this.api, this.id());
      if (page.status !== "published") return this.page.set(page);
      const [part, preview] = await Promise.all([readPagePart(this.api, this.id()), previewState(this.api)]);
      this.seen = { [pageKey(this.id())]: part.rev };
      this.saved = part.data.translations.map(wordsOf);
      this.words.set(this.saved);
      this.unsaved.set(false);
      this.page.set(page);
      this.canApply.set(preview.canApply);
      this.step.set(part.changed ? preview.newestStep : null);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load the page."));
    }
  }

  private async run(action: () => Promise<void>, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await action();
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
