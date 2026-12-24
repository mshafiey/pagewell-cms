import { CdkTrapFocus } from "@angular/cdk/a11y";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { isLocale } from "@pagewell/i18n";
import type { ContentStatus, Locale, Post, PostTranslation } from "@pagewell/schemas";
import { ApiError } from "../../core/api";
import { apiErrorMessage } from "../../core/api-client";
import { Auth } from "../../core/auth";
import { mayPublish } from "../../core/roles";
import { PostFieldsLink } from "../../posts/post-fields-link";
import { mayChange } from "../../posts/post-moves";
import { PreviewLinks } from "../../preview-links/preview-links";
import { LOCALE_LABELS, STATUS_LABELS, STATUS_TONES } from "../../shared/content";
import { siteOrigin } from "../../shared/live-site";
import { Running } from "../../shared/running";
import {
  directionOf,
  followMainLanguage,
  mainLocale,
  openingLocale,
  siteLocales,
} from "../../shared/site-languages";
import { TrashService } from "../../shared/trash";
import { TrashedNote } from "../../shared/trashed-note";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Icon } from "../../shared/ui/icon";
import type { TabItem } from "../../shared/ui/tabs";
import { Tabs } from "../../shared/ui/tabs";
import { ToastService } from "../../shared/ui/toast";
import { ReviewNoteCard } from "../review/review-note";
import { PostDetails } from "./post-details";
import { type DraftTranslations, metaOf, newDraft, type PostMeta, toInput } from "./post-draft";
import { PostSeo, type SeoEdit } from "./post-seo";
import { PostStatus } from "./post-status";
import { PostsStore } from "./posts.store";
import { RichTextEditor } from "./rich-text-editor";

const AUTOSAVE_MS = 3000;
const CANNOT_SAVE = "Not saved yet: give the post a title first.";
/** Tailwind `lg`: from here the panel is a column, not a sheet. */
const DESKTOP = "(min-width: 64rem)";
const CARD = "rounded-xl bg-surface p-4 shadow-sm";
const PANEL_OPEN =
  "fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] space-y-4 overflow-y-auto rounded-t-[22px] border-t border-border bg-bg p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg";
const PANEL_DESKTOP =
  "lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:space-y-4 lg:overflow-y-auto lg:p-0";

const CHANGED_WHILE_SAVING = "Not all of your words are saved yet. Try again in a moment.";
const CHANGED_SINCE =
  "Somebody changed this post since you opened it. Copy your words, then open the post again.";

@Component({
  selector: "pw-post-editor",
  imports: [
    ReviewNoteCard,
    CdkTrapFocus,
    RouterLink,
    Badge,
    Button,
    Icon,
    PostDetails,
    PostSeo,
    PostStatus,
    RichTextEditor,
    Tabs,
    TrashedNote,
    PostFieldsLink,
    PreviewLinks,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(keydown.escape)": "closeSheet()", "(window:beforeunload)": "dirty() && $event.preventDefault()" },
  templateUrl: "./post-editor.html",
})
export class PostEditor {
  /** Route param. Absent on `/posts/new`. */
  readonly id = input<string>();
  private readonly store = inject(PostsStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly trashes = inject(TrashService);
  protected readonly running = new Running();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private saving: Promise<void> = Promise.resolve();
  private readonly user = inject(Auth).user;
  protected readonly dirty = signal(false);
  private readonly failed = signal(false);
  /** For the question before leaving: a saved post saves by itself on the way out, unless that failed. */
  readonly unsaved = computed(() => this.dirty() && (!this.post() || this.failed()));
  protected readonly canChange = computed(() => mayChange(this.post(), this.user()));
  protected readonly canPublish = computed(() => mayPublish(this.user()?.role));
  protected readonly localesOf = (post: Post) => post.translations.map((t) => t.locale);

  protected readonly post = signal<Post | null>(null);
  protected readonly draft = signal<DraftTranslations>(newDraft());
  protected readonly meta = signal<PostMeta>(metaOf());
  /** Opens on the site's main language; a saved post opens on the language it was written in (22.11). */
  protected readonly locale = signal<string>(mainLocale());
  protected readonly saveState = signal("");
  /** Phone only: the side panel is open as a bottom sheet. */
  protected readonly sheet = signal(false);
  /** The site's languages, main one first. */
  protected readonly langTabs = computed<TabItem[]>(() =>
    siteLocales().map((id) => ({ id, label: LOCALE_LABELS[id] })),
  );
  protected readonly langLabels = LOCALE_LABELS;
  protected readonly dir = directionOf;
  protected readonly tones = STATUS_TONES;
  protected readonly labels = STATUS_LABELS;
  protected readonly siteUrl = siteOrigin();
  protected readonly panelClass = computed(() => `${this.sheet() ? PANEL_OPEN : "hidden"} ${PANEL_DESKTOP}`);
  private readonly settingsButton = viewChild("settingsButton", { read: ElementRef<HTMLButtonElement> });
  protected readonly card = CARD;

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) void this.open(id);
    });
    // A new one, nothing typed yet: follow the main language, also when the settings arrive late.
    followMainLanguage(
      this.locale,
      () => !!this.post() || Object.values(this.draft()).some((t) => t.title !== ""),
    );
    // A sheet left open while the window widens would stay modal inside the desktop column.
    const desktop = globalThis.matchMedia?.(DESKTOP);
    const onWiden = (e: MediaQueryListEvent) => e.matches && this.sheet.set(false);
    desktop?.addEventListener("change", onWiden);
    inject(DestroyRef).onDestroy(() => {
      desktop?.removeEventListener("change", onWiden);
      if (this.timer !== undefined) void this.save(true);
    });
  }

  /** Closes the phone sheet and gives focus back to the button that opened it. */
  protected closeSheet(): void {
    if (!this.sheet()) return;
    this.sheet.set(false);
    this.settingsButton()?.nativeElement.focus();
  }

  protected loc(): Locale {
    return isLocale(this.locale()) ? (this.locale() as Locale) : mainLocale();
  }

  private async open(id: string): Promise<void> {
    try {
      const post = await this.store.get(id);
      // Not when the owner already picked another language while it was loading.
      if (this.locale() === mainLocale()) this.locale.set(openingLocale(post.translations));
      this.load(post);
    } catch {
      this.toast.show("Could not open this post.", "danger");
      await this.router.navigate(["/posts"]);
    }
  }

  private load(post: Post): void {
    this.post.set(post);
    this.draft.set(newDraft(post.translations));
    this.meta.set(metaOf(post));
    this.dirty.set(false);
    this.failed.set(false);
  }

  protected edit<K extends keyof PostTranslation>(loc: Locale, key: K, value: PostTranslation[K]): void {
    this.draft.update((d) => ({ ...d, [loc]: { ...d[loc], [key]: value } }));
    this.changed();
  }

  protected editSeo(e: SeoEdit): void {
    this.edit(this.loc(), e.key, e.value);
  }

  protected editMeta(patch: Partial<PostMeta>): void {
    this.meta.update((m) => ({ ...m, ...patch }));
    this.changed();
  }

  private changed(): void {
    this.dirty.set(true);
    if (!this.post() || this.post()?.trashedAt) return;
    clearTimeout(this.timer);
    this.saveState.set("Unsaved changes");
    this.timer = setTimeout(() => void this.save(true), AUTOSAVE_MS);
  }

  /** One save at a time: each starts from the version the one before it made. */
  protected save(auto = false): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.saving = this.saving.then(() => this.saveNow(auto));
    return this.saving;
  }

  private async saveNow(auto: boolean): Promise<void> {
    const input = toInput(this.draft(), this.meta());
    if (!input) {
      // Next to the button too: on a phone the toast is easy to miss (22.12).
      this.failed.set(true);
      this.saveState.set(CANNOT_SAVE);
      if (!auto) this.toast.show(CANNOT_SAVE, "danger");
      return;
    }
    try {
      const current = this.post();
      // The button shows busy for the owner's own save, not for the autosave.
      const saved = await this.running.run(auto ? "autosave" : "save", () =>
        current ? this.store.update(current, input) : this.store.create(input),
      );
      this.post.set(saved);
      this.failed.set(false);
      // Words typed while it was saving wait for the next save.
      this.dirty.set(this.timer !== undefined);
      this.saveState.set(this.timer === undefined ? "Saved" : "Unsaved changes");
      if (!current) await this.router.navigate(["/posts", saved.id]);
    } catch (err) {
      this.failed.set(true);
      const changed = err instanceof ApiError && err.status === 409;
      const why = changed ? CHANGED_SINCE : apiErrorMessage(err, "Save failed");
      this.saveState.set(changed ? "Not saved" : why);
      if (changed || !auto) this.toast.show(why, "danger");
    }
  }

  protected async move(to: ContentStatus): Promise<void> {
    await this.running.run(to, () =>
      this.run((id, seen) => this.store.transition(id, { to, baseRevision: seen.updatedAt })),
    );
  }

  /** 18.11: back to draft with the reason the AI reads. */
  protected async sendBack(note: string): Promise<void> {
    await this.running.run("send-back", () =>
      this.run((id, seen) => this.store.transition(id, { to: "draft", note, baseRevision: seen.updatedAt })),
    );
  }

  protected async schedule(publishAt: string): Promise<void> {
    await this.running.run("scheduled", () =>
      this.run((id, seen) =>
        this.store.transition(id, { to: "scheduled", publishAt, baseRevision: seen.updatedAt }),
      ),
    );
  }

  protected async restore(revisionId: string): Promise<void> {
    await this.run((_, post) => this.store.restoreRevision(post, revisionId));
  }

  protected async trash(): Promise<void> {
    const post = this.post();
    if (!post) return;
    if (this.timer !== undefined) await this.save(true);
    await this.saving;
    // Not with words that are not saved: they would not come back with the post.
    if (this.dirty()) return void this.toast.show(CHANGED_WHILE_SAVING, "danger");
    if (await this.trashes.trash(this.store, "post", post)) await this.router.navigate(["/posts"]);
  }

  protected async untrash(): Promise<void> {
    const id = this.post()?.id;
    if (id && (await this.trashes.restore(this.store, "post", id))) await this.open(id);
  }

  private async run(action: (id: string, post: Post) => Promise<Post>): Promise<void> {
    const id = this.post()?.id;
    if (!id) return;
    if (this.timer !== undefined) await this.save(true);
    await this.saving;
    // Words that could not be saved would be lost.
    if (this.unsaved()) return;
    try {
      this.load(await action(id, this.post() as Post));
    } catch (err) {
      this.toast.show(apiErrorMessage(err, "That action was not allowed."), "danger");
    }
  }
}
