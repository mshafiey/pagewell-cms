import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import type { Category, Locale, Post } from "@pagewell/schemas";
import { Auth } from "../../core/auth";
import { afterTyping } from "../../shared/after-typing";
import {
  type ContentTab,
  contentTabs,
  entryTitle,
  LOCALE_LABELS,
  STATUS_LABELS,
  STATUS_TONES,
  tabFilter,
  termName,
  tintFor,
} from "../../shared/content";
import { shortDate } from "../../shared/short-date";
import { LANGUAGES } from "../../shared/site-languages";
import { TRASH_NOTE, TrashService } from "../../shared/trash";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { EmptyState } from "../../shared/ui/empty-state";
import { Control } from "../../shared/ui/form-field";
import { Icon } from "../../shared/ui/icon";
import { PageHeader } from "../../shared/ui/page-header";
import { Table } from "../../shared/ui/table";
import { Tabs } from "../../shared/ui/tabs";
import { TINT_CLASSES } from "../../shared/ui/tile";
import { PostsStore } from "./posts.store";

const CHIP = "inline-flex max-w-40 truncate rounded-full px-2 py-0.5 text-xs font-medium";

@Component({
  selector: "pw-post-list",
  host: { class: "pw-kit block" },
  imports: [FormsModule, RouterLink, Badge, Button, Card, Control, EmptyState, Icon, PageHeader, Table, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./post-list.html",
})
export class PostList {
  protected readonly store = inject(PostsStore);
  private readonly me = inject(Auth).user;
  protected readonly trashes = inject(TrashService);
  protected readonly trashNote = TRASH_NOTE;
  protected readonly locales = LANGUAGES.map((l) => l.id);
  protected readonly localeLabels = LOCALE_LABELS;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly tones = STATUS_TONES;
  protected readonly title = entryTitle;
  protected readonly categoryName = termName;
  protected readonly date = shortDate;

  protected readonly tab = signal<ContentTab>("all");
  protected readonly q = signal("");
  /** The list follows the search box while typing; Enter still searches at once. */
  protected readonly typed = afterTyping(() => void this.reload());
  protected readonly categoryId = signal("");
  protected readonly authorId = signal("");
  protected readonly locale = signal<Locale | "">("");

  protected readonly tabs = computed(() => contentTabs(this.store.counts()));
  protected readonly myId = computed(() => this.me()?.userId ?? "");
  /** Other people for the author filter (only when the role may list users). */
  protected readonly others = computed(() =>
    (this.store.authors() ?? []).filter((u) => u.id !== this.myId()),
  );
  private readonly categoryById = computed(
    () => new Map((this.store.categories() ?? []).map((c) => [c.id, c])),
  );
  private readonly nameById = computed(
    () => new Map((this.store.authors() ?? []).map((u) => [u.id, u.displayName])),
  );

  constructor() {
    inject(DestroyRef).onDestroy(this.typed.cancel);
    void this.store.loadLookups();
    // The top-bar search sends `?q=`; every change of it (and the first visit) reloads the list.
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.q.set(params.get("q") ?? "");
        void this.reload();
      });
  }

  protected pick(tab: string): void {
    this.tab.set(tab as ContentTab);
    void this.reload();
  }

  protected category(post: Post): Category | undefined {
    return post.categoryId ? this.categoryById().get(post.categoryId) : undefined;
  }

  protected author(post: Post): string | undefined {
    return post.authorId === this.myId() ? "You" : this.nameById().get(post.authorId);
  }

  protected chip(id: string): string {
    return `${CHIP} ${TINT_CLASSES[tintFor(id)]}`;
  }

  protected async trash(entry: Post): Promise<void> {
    if (await this.trashes.trash(this.store, "post", entry)) await this.afterTrash();
  }

  protected async restore(entry: Post): Promise<void> {
    if (await this.trashes.restore(this.store, "post", entry.id)) await this.afterTrash();
  }

  protected async deleteForever(entry: Post): Promise<void> {
    if (await this.trashes.deleteForever(this.store, "post", entry)) await this.afterTrash();
  }

  protected async emptyTrash(): Promise<void> {
    if (await this.trashes.emptyTrash(this.store, "post")) await this.afterTrash();
  }

  private async afterTrash(): Promise<void> {
    await Promise.all([this.reload(), this.store.loadLookups()]);
  }

  protected reload(): Promise<void> {
    this.typed.cancel(); // a search still waiting would ask again with the same words
    return this.store.load(this.filters());
  }

  protected more(): Promise<void> {
    return this.store.load(this.filters(), true);
  }

  private filters() {
    return {
      ...tabFilter(this.tab()),
      q: this.q().trim() || undefined,
      categoryId: this.categoryId() || undefined,
      authorId: this.authorId() || undefined,
      locale: this.locale() || undefined,
    };
  }
}
