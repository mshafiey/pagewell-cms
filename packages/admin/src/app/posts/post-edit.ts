import { Location } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { dirOf } from "@pagewell/i18n";
import type { Locale, Post, PostRevision } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { localeName } from "../core/locale-name";
import { readLocales } from "../core/site-locales";
import { STATUS_LABEL } from "../core/status";
import type { HoldsWork } from "../core/unsaved.guard";
import { PreviewLinks } from "../preview-links/preview-links";
import { PostCover } from "./post-cover";
import { PostFieldsLink } from "./post-fields-link";
import { type PostWords, postWords, translationsOf } from "./post-form";
import { PostLanguage } from "./post-language";
import { type Move, mayChange, mayScheduleOrTrash, movesFor, scheduleAt } from "./post-moves";
import { PostTopics } from "./post-topics";
import { PostVersions } from "./post-versions";
import { createPost, movePost, readPost, restoreVersion, savePost, trashPost } from "./posts.api";
import { PublishLater } from "./publish-later";
import type { Topics } from "./topic-names";

const NO_TOPICS: Topics = { categoryId: null, tagIds: [] };

/**
 * Writes a new post (no `id`) or changes one: its words in every language of the site and its state.
 * Saving a live post changes the website at once, and the save button says so.
 */
@Component({
  selector: "pw-post-edit",
  imports: [
    RouterLink,
    PostCover,
    PostFieldsLink,
    PostTopics,
    PublishLater,
    PostLanguage,
    PostVersions,
    PreviewLinks,
  ],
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
    pw-post-language {
      display: block;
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
      <form class="stack" (submit)="$event.preventDefault(); save()" [attr.inert]="canChange() && !restoring() ? null : ''">
        @for (w of words; track w.locale; let i = $index) {
          <details class="card" [open]="i === 0 || has(w.locale)" [attr.lang]="w.locale" [attr.dir]="dir(w.locale)">
            <summary lang="en">{{ name(w.locale) }}</summary>
            <pw-post-language [words]="w" (changed)="change(i, $event)" />
          </details>
        }
        <pw-post-cover [mediaId]="cover()" (changed)="setCover($event)" />
        <pw-post-topics [value]="topics()" [locale]="words[0]!.locale" (changed)="setTopics($event)" />
        <div class="row">
          <button type="submit" [disabled]="busy()">{{ saveLabel() }}</button>
          @for (move of moves(); track move.label) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="go(move)">{{ move.label }}</button>
          }
          @if (post() && laterOrTrash()) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="trash()">Move to trash</button>
          }
        </div>
        @if (laterOrTrash()) { <pw-publish-later [busy]="busy()" (chosen)="go(scheduleAt($event))" /> }
      </form>
      @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
      @if (post(); as saved) {
        <pw-post-fields-link [postId]="saved.id" />
        @if (canChange()) { <pw-post-versions [post]="saved" [unsaved]="unsaved()" [busy]="busy()" (chosen)="bringBack($event)" /> }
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
  private readonly router = inject(Router);
  private readonly user = inject(Auth).user;
  readonly id = input<string>();
  /** The post as the server has it; null until a new one is saved. */
  protected readonly post = signal<Post | null>(null);
  protected readonly words = signal<PostWords[] | null>(null);
  protected readonly cover = signal<string | null>(null);
  protected readonly topics = signal<Topics>(NO_TOPICS);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  readonly unsaved = signal(false);
  /** An older version is on its way: words typed now would be lost, so the form waits. */
  protected readonly restoring = signal(false);
  protected readonly canChange = computed(() => mayChange(this.post(), this.user()));
  protected readonly moves = computed(() => movesFor(this.post()?.status ?? "draft", this.user()?.role));
  protected readonly laterOrTrash = computed(() =>
    mayScheduleOrTrash(this.post()?.status ?? "draft", this.user()?.role),
  );
  protected readonly scheduleAt = scheduleAt;
  protected readonly when = (iso: string) => new Date(iso).toLocaleString(document.documentElement.lang);
  protected readonly saveLabel = computed(() =>
    this.post()?.status === "published" ? "Save and update the website" : "Save",
  );
  private locales: Locale[] = [];

  protected readonly status = STATUS_LABEL;
  protected readonly name = (locale: string) => localeName(locale);
  protected readonly dir = dirOf;
  protected readonly localesOf = (post: Post) => post.translations.map((t) => t.locale);
  protected readonly has = (locale: Locale) => !!this.post()?.translations.some((t) => t.locale === locale);

  constructor() {
    effect(() => void this.load(this.id()));
  }

  protected setCover(mediaId: string | null): void {
    this.cover.set(mediaId);
    this.touched();
  }

  protected setTopics(topics: Topics): void {
    this.topics.set(topics);
    this.touched();
  }

  private touched(): void {
    this.unsaved.set(true);
    this.notice.set("");
  }

  protected async save(): Promise<void> {
    await this.run(async () => {
      if (await this.saveWords()) this.notice.set("Saved.");
    }, "Could not save the post.");
  }

  protected async go(move: Move): Promise<void> {
    await this.run(async () => {
      const post = await this.savedPost();
      if (!post) return;
      this.post.set(await movePost(this.api, post, move));
      this.notice.set(move.done);
    }, "Could not change the state of the post.");
  }

  protected async trash(): Promise<void> {
    await this.run(async () => {
      const post = await this.savedPost();
      if (!post) return;
      await trashPost(this.api, post.id);
      this.unsaved.set(false);
      await this.router.navigateByUrl("/posts/trash");
    }, "Could not move the post to the trash.");
  }

  protected async bringBack(version: PostRevision): Promise<void> {
    this.restoring.set(true);
    await this.run(async () => {
      const before = this.post();
      if (!before) return;
      const post = await restoreVersion(this.api, before.id, version.id);
      this.post.set(post);
      this.show(post);
      this.notice.set("The older version is back.");
    }, "Could not bring back the version.");
    this.restoring.set(false);
  }

  protected change(index: number, part: Partial<PostWords>): void {
    this.words.update((all) => all?.map((w, i) => (i === index ? { ...w, ...part } : w)) ?? null);
    this.touched();
  }

  /** The post with everything on the screen saved, so what moves on is what the person sees; else null. */
  private async savedPost(): Promise<Post | null> {
    if ((this.unsaved() || !this.post()) && !(await this.saveWords())) return null;
    if (!this.unsaved()) return this.post();
    // Words typed while the save ran are not in the saved post.
    this.error.set("The text changed while it was being saved. Press the button again.");
    return null;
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
