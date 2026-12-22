import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Category, Locale, Tag } from "@pagewell/schemas";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { readLocales } from "../core/site-locales";
import { type HoldsWork, leaveWork } from "../core/unsaved.guard";
import { categoryChoices, termName } from "../posts/topic-names";
import { TermEdit } from "./term-edit";
import { deleteTerm, type Kind, listCategories, listTags, type Term } from "./topics.api";

type Site = { locales: Locale[]; categories: Category[]; tags: Tag[] };
/** What is in the form: the stored one as it was when the form opened, or null for a new one. */
type Chosen = { kind: Kind; term: Term | null };

const LISTS: readonly { kind: Kind; title: string; none: string; gone: string }[] = [
  {
    kind: "category",
    title: "Categories",
    none: "No categories yet. A post has one category, like “Trips”, and visitors get a page with all its posts.",
    gone: "Its posts stay, without a category, and its page goes away. Remove its links under Menus too.",
  },
  {
    kind: "tag",
    title: "Tags",
    none: "No tags yet. A post can have several tags, like “summer” and “food”.",
    gone: "Its posts stay, without this tag.",
  },
];

/** The categories and tags of the site. A change is live at once. */
@Component({
  selector: "pw-topics",
  imports: [RouterLink, TermEdit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  styles: `
    li > .row > span {
      flex: 1;
      overflow-wrap: anywhere;
    }
    section {
      margin-block-end: 1.5rem;
    }
  `,
  template: `
    <p><a routerLink="/settings">← Settings</a></p>
    <h1>Categories and tags</h1>
    <p class="muted">They group your posts, so readers find more of the same. Visitors see a change as soon as you save.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    @if (site(); as site) {
      @for (list of lists; track list.kind) {
        <section class="stack" [attr.aria-label]="list.title">
          <h2>{{ list.title }}</h2>
          @if (editing()?.kind === list.kind) {
            <pw-term-edit [kind]="list.kind" [term]="editing()?.term ?? null" [categories]="site.categories" [locales]="site.locales"
              (saved)="saved($event)" (outdated)="load()" (cancelled)="edit(null)" />
          } @else {
            <button type="button" [class.secondary]="names()[list.kind].length" (click)="edit({ kind: list.kind, term: null })">New {{ list.kind }}</button>
          }
          <ul class="card list">
            @for (item of names()[list.kind]; track item.id) {
              <li [attr.aria-label]="item.name">
                @if (deleting() === item.id) {
                  <p>Delete “{{ item.name }}”? {{ list.gone }}</p>
                  <div class="row">
                    <button type="button" [disabled]="attempt.busy()" (click)="remove(list.kind, item)">Yes, delete it</button>
                    <button type="button" class="secondary" (click)="deleting.set('')">Cancel</button>
                  </div>
                } @else {
                  <div class="row">
                    <span dir="auto">{{ item.name }}</span>
                    <button type="button" class="secondary" [attr.aria-label]="'Change ' + item.name" (click)="edit({ kind: list.kind, term: find(list.kind, item.id) })">Change</button>
                    <button type="button" class="secondary" [attr.aria-label]="'Delete ' + item.name" (click)="deleting.set(item.id)">Delete</button>
                  </div>
                }
              </li>
            } @empty {
              <li class="muted">{{ list.none }}</li>
            }
          </ul>
        </section>
      }
    } @else if (!attempt.error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class Topics implements HoldsWork {
  private readonly api = inject(Api);
  private readonly form = viewChild(TermEdit);
  protected readonly lists = LISTS;
  protected readonly site = signal<Site | null>(null);
  protected readonly editing = signal<Chosen | null>(null);
  protected readonly deleting = signal("");
  protected readonly attempt = new Attempt();
  protected readonly notice = signal("");
  /** The names to show, in the main language. */
  protected readonly names = computed(() => {
    const { categories = [], tags = [], locales = [] } = this.site() ?? {};
    const main = locales[0] as Locale;
    return {
      category: categoryChoices(categories, main),
      tag: tags
        .map((tag) => ({ id: tag.id, name: termName(tag, main) }))
        .sort((a, b) => a.name.localeCompare(b.name, main)),
    };
  });

  constructor() {
    void this.load();
  }

  unsaved(): boolean {
    return this.form()?.unsaved() ?? false;
  }

  /** Opens another form, or none; unsaved words in the open one are asked about first. */
  protected edit(next: Chosen | null): void {
    if (!leaveWork(this)) return;
    this.editing.set(next);
    this.notice.set("");
  }

  protected find(kind: Kind, id: string): Term | null {
    const all: readonly Term[] = (kind === "tag" ? this.site()?.tags : this.site()?.categories) ?? [];
    return all.find((t) => t.id === id) ?? null;
  }

  protected saved(name: string): void {
    this.editing.set(null);
    this.notice.set(`“${name}” is saved.`);
    void this.load();
  }

  protected async remove(kind: Kind, { id, name }: { id: string; name: string }): Promise<void> {
    this.notice.set("");
    const isDeleted = await this.attempt.run(
      () => deleteTerm(this.api, kind, id),
      "Could not delete it. Try again.",
    );
    this.deleting.set("");
    if (!isDeleted) return;
    this.notice.set(`“${name}” is deleted.`);
    if (this.editing()?.term?.id === id) this.editing.set(null);
    await this.load();
  }

  /** Reads the lists again. The open form keeps its words: it has its own copy of what it changes. */
  protected async load(): Promise<void> {
    await this.attempt.run(async () => {
      const [locales, categories, tags] = await Promise.all([
        readLocales(this.api),
        listCategories(this.api),
        listTags(this.api),
      ]);
      this.site.set({ locales, categories, tags });
    }, "Could not load the categories and tags. Reload the page.");
  }
}
