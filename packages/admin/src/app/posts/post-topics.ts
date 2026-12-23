import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from "@angular/core";
import type { Category, Locale, Tag } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { categoryChoices, TAGS_MAX, type Topics, termName, withTag } from "./topic-names";

/** Chooses the category and the tags of a post from the ones the site has. */
@Component({
  selector: "pw-post-topics",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    fieldset {
      border: 0;
      margin: 0;
      padding: 0;
    }
  `,
  template: `
    <section class="card stack" aria-label="Category and tags">
      <strong>Category and tags</strong>
      @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
      @if (categories(); as all) {
        @if (all.length) {
          <label class="field">Category
            <select (change)="setCategory($any($event.target).value)">
              <option value="" [selected]="value().categoryId === null">None</option>
              @for (c of all; track c.id) { <option [value]="c.id" [selected]="c.id === value().categoryId">{{ c.name }}</option> }
            </select>
          </label>
        }
        @if (tags().length) {
          <fieldset>
            <legend>Tags</legend>
            <div class="row">
              @for (tag of tags(); track tag.id) {
                <label><input type="checkbox" [checked]="has(tag.id)" [disabled]="!has(tag.id) && full()" (change)="setTag(tag.id, $any($event.target).checked)" /> <span dir="auto">{{ tag.name }}</span></label>
              }
            </div>
            @if (full()) { <p class="muted">A post holds up to {{ max }} tags. Take one out to choose another.</p> }
          </fieldset>
        }
        @if (!all.length && !tags().length) { <p class="muted">This site has no categories or tags yet. An editor, admin or owner makes them under Settings, Categories and tags.</p> }
      }
    </section>
  `,
})
export class PostTopics {
  private readonly api = inject(Api);
  readonly value = input.required<Topics>();
  /** The site's main language: names show in it. */
  readonly locale = input.required<Locale>();
  /**
   * One change, to apply to the newest topics: `value` is the one last drawn, and a second quick change
   * made from it would undo the first.
   */
  readonly changed = output<(topics: Topics) => Topics>();
  protected readonly error = signal("");
  private readonly loaded = signal<{ categories: Category[]; tags: Tag[] } | null>(null);
  protected readonly categories = computed(() => {
    const loaded = this.loaded();
    return loaded && categoryChoices(loaded.categories, this.locale());
  });
  protected readonly tags = computed(() =>
    (this.loaded()?.tags ?? []).map((tag) => ({ id: tag.id, name: termName(tag, this.locale()) })),
  );
  protected readonly max = TAGS_MAX;
  protected readonly full = computed(() => this.value().tagIds.length >= TAGS_MAX);
  protected readonly has = (id: string) => this.value().tagIds.includes(id);

  constructor() {
    void this.load();
  }

  protected setCategory(id: string): void {
    this.changed.emit((topics) => ({ ...topics, categoryId: id || null }));
  }

  protected setTag(id: string, on: boolean): void {
    this.changed.emit((topics) => withTag(topics, id, on));
  }

  /** When the lists cannot load, the post keeps the topics it has. */
  private async load(): Promise<void> {
    try {
      const [categories, tags] = await Promise.all([
        this.api.get<Category[]>("categories"),
        this.api.get<Tag[]>("tags"),
      ]);
      this.loaded.set({ categories, tags });
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load the categories and tags."));
    }
  }
}
