import { Location } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { dirOf } from "@pagewell/i18n";
import type { Locale, Post, RichTextDoc } from "@pagewell/schemas";
import { listApps } from "../apps/apps.api";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { localeName } from "../core/locale-name";
import { readLocales } from "../core/site-locales";
import { STATUS_LABEL } from "../core/status";
import type { HoldsWork } from "../core/unsaved.guard";
import { PreviewLinks } from "../preview-links/preview-links";
import { PostCover } from "./post-cover";
import { postFieldsApps } from "./post-fields.api";
import { type PostWords, postWords, suggestedSlug, translationsOf } from "./post-form";
import { type Move, mayChange, maySchedule, movesFor, scheduleAt } from "./post-moves";
import { PostTopics } from "./post-topics";
import { createPost, movePost, readPost, savePost } from "./posts.api";
import { PublishLater } from "./publish-later";
import { RichTextEditor } from "./rich-text-editor";
import type { Topics } from "./topic-names";

const NO_TOPICS: Topics = { categoryId: null, tagIds: [] };

type Field = "title" | "slug" | "summary" | "seoTitle" | "seoDescription";

/**
 * Writes a new post (no `id`) or changes one: its words in every language of the site and its state.
 * Saving a live post changes the website at once, and the save button says so.
 */
@Component({
  selector: "pw-post-edit",
  imports: [RouterLink, PostCover, PostTopics, PublishLater, RichTextEditor, PreviewLinks],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  styles: `
    pw-preview-links {
      display: block;
      margin-block-start: 1.5rem;
    }
    summary {
      cursor: pointer;
      font-weight: 700;
    }
    .words {
      margin-block-start: 0.9rem;
    }
  `,
  template: `
    <p><a routerLink="/posts">← Posts</a></p>
    <h1>{{ post() ? "Edit post" : "New post" }}</h1>
    @if (words(); as words) {
      @if (post(); as saved) {
        <p class="muted">State: {{ status[saved.status] }}@if (saved.status === "scheduled" && saved.publishAt) {, goes live {{ when(saved.publishAt) }}}</p>
        @if (saved.reviewNote) { <p>Note: “{{ saved.reviewNote.text }}”</p> }
      }
      @if (!canChange()) {
        <p>You can read this post, but you cannot change it.</p>
      }
      <form class="stack" (submit)="$event.preventDefault(); save()" [attr.inert]="canChange() ? null : ''">
        @for (w of words; track w.locale; let i = $index) {
          <details class="card" [open]="i === 0 || has(w.locale)" [attr.lang]="w.locale" [attr.dir]="dir(w.locale)">
            <summary lang="en">{{ name(w.locale) }}</summary>
            <div class="stack words">
              <label class="field"><span lang="en">Title</span>
                <input name="title-{{ i }}" maxlength="200" [value]="w.title" (input)="set(i, 'title', $event)" />
              </label>
              <label class="field"><span lang="en">Summary</span>
                <textarea name="summary-{{ i }}" rows="2" maxlength="500" [value]="w.summary ?? ''" (input)="set(i, 'summary', $event)"></textarea>
              </label>
              <pw-rich-text-editor label="Text" [doc]="w.body" (changed)="setBody(i, $event)" />
              <label class="field"><span lang="en">Address</span>
                <input name="slug-{{ i }}" [value]="w.slug" [placeholder]="slug(w)" (input)="set(i, 'slug', $event)" />
              </label>
              <label class="field"><span lang="en">Title for search engines</span>
                <input name="seo-title-{{ i }}" maxlength="70" [value]="w.seoTitle ?? ''" (input)="set(i, 'seoTitle', $event)" />
              </label>
              <label class="field"><span lang="en">Summary for search engines</span>
                <textarea name="seo-{{ i }}" rows="2" maxlength="160" [value]="w.seoDescription ?? ''" (input)="set(i, 'seoDescription', $event)"></textarea>
              </label>
            </div>
          </details>
        }
        <pw-post-cover [mediaId]="cover()" (changed)="setCover($event)" />
        <pw-post-topics [value]="topics()" [locale]="words[0]!.locale" (changed)="setTopics($event)" />
        <div class="row">
          <button type="submit" [disabled]="busy()">{{ saveLabel() }}</button>
          @for (move of moves(); track move.label) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="go(move)">{{ move.label }}</button>
          }
        </div>
        @if (later()) { <pw-publish-later [busy]="busy()" (chosen)="go(scheduleAt($event))" /> }
      </form>
      @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
      @if (post(); as saved) {
        @if (postFields()) { <p><a [routerLink]="['/posts', saved.id, 'fields']">Fields from apps</a></p> }
        @if (canChange() && (saved.status === "draft" || saved.status === "in_review")) {
          <pw-preview-links [target]="{ kind: 'post', id: saved.id }" [locales]="localesOf(saved)" />
        }
      }
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class PostEdit implements HoldsWork {
  private readonly api = inject(Api);
  private readonly location = inject(Location);
  private readonly user = inject(Auth).user;
  readonly id = input<string>();
  /** The post as the server has it; null until a new one is saved. */
  protected readonly post = signal<Post | null>(null);
  protected readonly words = signal<PostWords[] | null>(null);
  protected readonly cover = signal<string | null>(null);
  protected readonly topics = signal<Topics>(NO_TOPICS);
  /** Some app that is on adds fields to posts. */
  protected readonly postFields = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  readonly unsaved = signal(false);
  protected readonly canChange = computed(() => mayChange(this.post(), this.user()));
  protected readonly moves = computed(() => movesFor(this.post()?.status ?? "draft", this.user()?.role));
  protected readonly later = computed(() => maySchedule(this.post()?.status ?? "draft", this.user()?.role));
  protected readonly scheduleAt = scheduleAt;
  protected readonly when = (iso: string) => new Date(iso).toLocaleString(document.documentElement.lang);
  protected readonly saveLabel = computed(() =>
    this.post()?.status === "published" ? "Save and update the website" : "Save",
  );
  private locales: Locale[] = [];

  protected readonly status = STATUS_LABEL;
  protected readonly name = (locale: string) => localeName(locale);
  protected readonly dir = dirOf;
  protected readonly slug = suggestedSlug;
  protected readonly localesOf = (post: Post) => post.translations.map((t) => t.locale);
  protected readonly has = (locale: Locale) => !!this.post()?.translations.some((t) => t.locale === locale);

  constructor() {
    effect(() => void this.load(this.id()));
    void listApps(this.api).then(
      (apps) => this.postFields.set(postFieldsApps(apps).length > 0),
      () => this.postFields.set(false),
    );
  }

  protected set(index: number, field: Field, event: Event): void {
    this.change(index, { [field]: (event.target as HTMLInputElement | HTMLTextAreaElement).value });
  }

  protected setBody(index: number, body: RichTextDoc): void {
    this.change(index, { body });
  }

  protected setCover(mediaId: string | null): void {
    this.cover.set(mediaId);
    this.unsaved.set(true);
    this.notice.set("");
  }

  protected setTopics(topics: Topics): void {
    this.topics.set(topics);
    this.unsaved.set(true);
    this.notice.set("");
  }

  protected async save(): Promise<void> {
    await this.run(async () => {
      if (await this.saveWords()) this.notice.set("Saved.");
    }, "Could not save the post.");
  }

  /** Saves first, so what goes live or to approval is what the person sees. */
  protected async go(move: Move): Promise<void> {
    await this.run(async () => {
      if ((this.unsaved() || !this.post()) && !(await this.saveWords())) return;
      const post = this.post();
      if (!post) return;
      // Words typed while the save ran are not in the saved post: never publish without them.
      if (this.unsaved()) {
        this.error.set("The text changed while it was being saved. Press the button again.");
        return;
      }
      this.post.set(await movePost(this.api, post, move));
      this.notice.set(move.done);
    }, "Could not change the state of the post.");
  }

  private change(index: number, part: Partial<PostWords>): void {
    this.words.update((all) => all?.map((w, i) => (i === index ? { ...w, ...part } : w)) ?? null);
    this.unsaved.set(true);
    this.notice.set("");
  }

  /** False when some words cannot be saved yet; the screen then says why. */
  private async saveWords(): Promise<boolean> {
    const sent = this.words() ?? [];
    const before = this.post();
    const { translations, problem } = translationsOf(sent, before);
    if (problem || translations.length === 0) {
      const where = problem ? ` in ${localeName(problem)}` : "";
      this.error.set(`Write a title${where} first, with at least one letter or number.`);
      return false;
    }
    const topics = this.topics();
    const input = { translations, coverMediaId: this.cover(), ...topics };
    const saved = await (before ? savePost(this.api, before, input) : createPost(this.api, input));
    this.post.set(saved);
    // The address now names the post, so a reload opens it; the screen itself stays.
    if (!before) this.location.replaceState(`/posts/${saved.id}`);
    // Words typed while the save ran stay on the screen and still wait to be saved.
    if (this.words() === sent && this.cover() === input.coverMediaId && this.topics() === topics) {
      this.show(saved);
      this.keepBodies(sent);
    }
    return true;
  }

  private show(post: Post | null): void {
    this.words.set(postWords(post, this.locales));
    this.cover.set(post?.coverMediaId ?? null);
    this.topics.set(post ? { categoryId: post.categoryId, tagIds: post.tagIds } : NO_TOPICS);
    this.unsaved.set(false);
  }

  /** The text on the screen stays as it is after a save, so undo and the cursor keep working. */
  private keepBodies(sent: readonly PostWords[]): void {
    const bodyOf = (w: PostWords) => sent.find((s) => s.locale === w.locale)?.body ?? w.body;
    this.words.update((all) => all?.map((w) => ({ ...w, body: bodyOf(w) })) ?? null);
  }

  private async load(id: string | undefined): Promise<void> {
    this.words.set(null);
    this.error.set("");
    try {
      const [locales, post] = await Promise.all([readLocales(this.api), id ? readPost(this.api, id) : null]);
      if (id !== this.id()) return;
      this.locales = locales;
      this.post.set(post);
      this.show(post);
    } catch (err) {
      if (id === this.id()) this.error.set(errorMessage(err, "Could not load the post."));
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
