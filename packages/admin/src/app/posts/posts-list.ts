import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Category, Locale, Post } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { dateOnly } from "../core/dates";
import { localeName } from "../core/locale-name";
import { mayPublish } from "../core/roles";
import { Site } from "../core/site";
import { STATUS_LABEL } from "../core/status";
import { EmptyState } from "../shared/empty-state";
import { Tabs } from "../shared/filter-tabs";
import { Icon } from "../shared/icon";
import { listCategories } from "../topics/topics.api";
import { listPosts, type PostFilter } from "./posts.api";

const TABS = [
  { id: "all", label: "All", filter: {} },
  { id: "draft", label: "Drafts", filter: { status: "draft" } },
  { id: "ai", label: "AI drafts", filter: { status: "draft", ai: "true" } },
  { id: "in_review", label: "Waiting", filter: { status: "in_review" } },
  { id: "scheduled", label: "Scheduled", filter: { status: "scheduled" } },
  { id: "published", label: "Live", filter: { status: "published" } },
] as const satisfies readonly { id: string; label: string; filter: PostFilter }[];
type Tab = (typeof TABS)[number]["id"];

const TYPING_MS = 300;

/** The posts of the site with their state, the last changed first, by state, words, category, writer and language; a post opens in the editor. */
@Component({
  selector: "pw-posts-list",
  imports: [RouterLink, EmptyState, Icon, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-block-end: 1rem;
    }
    .filters :is(input, select) {
      inline-size: auto;
      margin: 0;
    }
    .search {
      position: relative;
      flex: 0 1 16rem;
    }
    .search pw-icon {
      position: absolute;
      inset-block-start: 0.8rem;
      inset-inline-start: 0.75rem;
      inline-size: 1rem;
      block-size: 1rem;
      color: var(--fg-faint);
    }
    .search input {
      inline-size: 100%;
      padding-inline-start: 2.25rem;
    }
    @media (max-width: 40rem) {
      .search {
        flex-basis: 100%;
      }
      select {
        flex: 1;
        min-inline-size: 0;
      }
    }
  `,
  template: `
    <div class="head">
      <div>
        <h1>Posts</h1>
        <p class="muted">Write, schedule and review your stories.</p>
      </div>
      <div class="row">
        @if (mayPublish(role())) { <a class="button secondary" routerLink="/posts/trash">Trash</a> }
        <a class="button" routerLink="/posts/new"><pw-icon name="plus" />Write a new post</a>
      </div>
    </div>
    <pw-tabs label="Which posts" [tabs]="tabs" [shown]="tab()" (chosen)="tab.set($event); reload()" />
    <div class="filters field">
      <span class="search">
        <pw-icon name="search" />
        <input type="search" dir="auto" maxlength="100" placeholder="Search titles and summaries" aria-label="Search titles and summaries" (input)="typed(value($event))" />
      </span>
      @if (categories().length) {
        <select aria-label="Category" (change)="narrow('categoryId', value($event))">
          <option value="">All categories</option>
          @for (c of categories(); track c.id) { <option [value]="c.id">{{ c.translations[0]?.name }}</option> }
        </select>
      }
      <select aria-label="Writer" (change)="narrow('authorId', value($event))">
        <option value="">Anyone</option>
        <option [value]="myId()">Mine</option>
      </select>
      @if (locales().length > 1) {
        <select aria-label="Language" (change)="narrow('locale', value($event))">
          <option value="">All languages</option>
          @for (l of locales(); track l) { <option [value]="l">{{ name(l) }}</option> }
        </select>
      }
    </div>
    @if (error()) {
      <p role="alert" class="error">{{ error() }}</p>
    } @else if (posts() === null) {
      <p class="muted">Loading…</p>
    } @else if (posts()?.length === 0) {
      @if (filtered()) {
        <pw-empty-state icon="pen" tint="violet" title="No posts here" hint="Nothing matches this tab and these filters." />
      } @else {
        <pw-empty-state icon="pen" tint="violet" title="This site has no posts yet." hint="Write the first one, or ask your AI assistant for a draft." />
      }
    } @else {
      <table class="card">
        <thead><tr><th>Title</th><th>State</th><th>Languages</th><th>Changed</th></tr></thead>
        <tbody>
          @for (post of posts(); track post.id) {
            <tr>
              <td><a dir="auto" [routerLink]="['/posts', post.id]">{{ post.translations[0]?.title }}</a></td>
              <td data-label="State"><span class="badge {{ post.status }}">{{ status[post.status] }}</span></td>
              <td data-label="Languages">{{ languages(post) }}</td>
              <td data-label="Changed" class="muted">{{ day(post.updatedAt) }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (next()) { <p><button type="button" class="secondary" (click)="load()">Show more</button></p> }
    }
  `,
})
export class PostsList {
  private readonly api = inject(Api);
  private readonly user = inject(Auth).user;
  protected readonly role = () => this.user()?.role;
  protected readonly myId = () => this.user()?.userId;
  protected readonly mayPublish = mayPublish;
  protected readonly status = STATUS_LABEL;
  protected readonly tabs = TABS;
  protected readonly day = dateOnly;
  protected readonly name = (locale: Locale) => localeName(locale);
  protected readonly tab = signal<Tab>("all");
  private readonly narrowed = signal<PostFilter>({});
  protected readonly filtered = computed(
    () => this.tab() !== "all" || Object.values(this.narrowed()).some(Boolean),
  );
  protected readonly categories = signal<Category[]>([]);
  protected readonly locales = inject(Site).locales;
  protected readonly posts = signal<Post[] | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly error = signal("");
  private typing: ReturnType<typeof setTimeout> | undefined;
  /** The list asked for last: the answer for an earlier one comes too late. */
  private asked = {};

  constructor() {
    void this.load();
    // The list works without this filter if it cannot load.
    listCategories(this.api).then(
      (all) => this.categories.set(all),
      () => {},
    );
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected languages(post: Post): string {
    return post.translations.map((t) => localeName(t.locale)).join(", ");
  }

  protected typed(words: string): void {
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.narrow("q", words.trim()), TYPING_MS);
  }

  protected narrow(key: keyof PostFilter, value: string): void {
    this.narrowed.update((filter) => ({ ...filter, [key]: value }));
    this.reload();
  }

  protected reload(): void {
    this.posts.set(null);
    this.next.set(null);
    this.error.set("");
    void this.load();
  }

  protected async load(): Promise<void> {
    const asked = {};
    this.asked = asked;
    const filter = { ...this.narrowed(), ...TABS.find((t) => t.id === this.tab())?.filter };
    try {
      const list = await listPosts(this.api, this.next(), filter);
      if (this.asked !== asked) return;
      this.posts.update((old) => [...(old ?? []), ...list.items]);
      this.next.set(list.nextCursor);
    } catch (err) {
      if (this.asked === asked) this.error.set(errorMessage(err, "Could not load the posts."));
    }
  }
}
