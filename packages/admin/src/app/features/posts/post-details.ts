import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { Media } from "@pagewell/schemas";
import { termName, tintFor } from "../../shared/content";
import { inSiteLanguage } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { Checkbox } from "../../shared/ui/checkbox";
import { Control, FormField } from "../../shared/ui/form-field";
import { TINT_CLASSES } from "../../shared/ui/tile";
import { MediaStore, mediaUrl } from "../media/media.store";
import { MediaPicker } from "../media/media-picker";
import { TaxonomyStore } from "../taxonomy/taxonomy.store";
import type { PostMeta } from "./post-draft";

const MAX_TAGS = 20;
const TAG = "inline-flex min-h-9 items-center rounded-full px-3 text-sm font-medium ring-1 ring-inset";

/** Side panel: cover image, featured mark, category and tags (shared by every language). */
@Component({
  selector: "pw-post-details",
  imports: [FormsModule, Button, Checkbox, Control, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block space-y-5" },
  template: `
    <section aria-labelledby="pd-image">
      <h3 id="pd-image" class="mb-2 text-sm font-semibold">Cover image</h3>
      @if (cover(); as m) {
        <img [src]="thumb(m)" [alt]="altOf(m)" class="aspect-video w-full rounded-xl object-cover" />
        <div class="mt-2 flex gap-2">
          <button pwButton variant="secondary" size="sm" (click)="pick()">Change</button>
          <button pwButton variant="ghost" size="sm" (click)="setCover(null)">Remove</button>
        </div>
      } @else {
        <button type="button" (click)="pick()"
          class="pw-press grid aspect-video w-full place-items-center rounded-xl border-2 border-dashed border-border-strong text-sm text-fg-muted hover:bg-hover">
          ＋ Choose an image
        </button>
      }
    </section>

    <div>
      <pw-checkbox [checked]="meta().featured" (checkedChange)="changed.emit({ featured: $event })">
        <span class="font-medium">Featured post</span>
      </pw-checkbox>
      <p class="mt-1 text-sm text-fg-muted">Sections that show only featured posts will include it.</p>
    </div>

    <pw-form-field label="Category">
      <select pwSelect [ngModel]="meta().categoryId ?? ''" (ngModelChange)="changed.emit({ categoryId: $event || null })">
        <option value="">No category</option>
        @for (c of taxonomy.categories(); track c.id) {
          <option [value]="c.id">{{ name(c) }}</option>
        }
      </select>
    </pw-form-field>

    <section aria-labelledby="pd-tags">
      <h3 id="pd-tags" class="mb-2 text-sm font-semibold">Tags</h3>
      <div class="flex flex-wrap gap-1.5">
        @for (t of taxonomy.tags(); track t.id) {
          <button class="pw-press" type="button" dir="auto" [attr.aria-pressed]="meta().tagIds.includes(t.id)" (click)="toggleTag(t.id)" [class]="tagClass(t.id)">
            {{ name(t) }}
          </button>
        } @empty {
          <p class="text-sm text-fg-muted">No tags yet. Add them under Categories &amp; tags.</p>
        }
      </div>
    </section>
  `,
})
export class PostDetails {
  readonly meta = input.required<PostMeta>();
  readonly changed = output<Partial<PostMeta>>();
  protected readonly taxonomy = inject(TaxonomyStore);
  private readonly media = inject(MediaStore);
  private readonly picker = inject(MediaPicker);
  protected readonly cover = signal<Media | null>(null);
  protected readonly name = termName;

  constructor() {
    if (this.taxonomy.categories().length === 0) void this.taxonomy.load();
    effect(() => {
      const id = this.meta().coverMediaId;
      if (id && id !== this.cover()?.id) void this.loadCover(id);
      if (!id) this.cover.set(null);
    });
  }

  private async loadCover(id: string): Promise<void> {
    try {
      const m = await this.media.get(id);
      if (this.meta().coverMediaId === id) this.cover.set(m);
    } catch {
      this.cover.set(null);
    }
  }

  protected thumb(m: Media): string {
    return mediaUrl(m, m.variants.includes(480) ? 480 : undefined);
  }

  protected altOf(m: Media): string {
    return inSiteLanguage(m.alt)?.alt ?? "";
  }

  protected async pick(): Promise<void> {
    const m = await this.picker.pick();
    if (m) this.setCover(m);
  }

  protected setCover(m: Media | null): void {
    this.cover.set(m);
    this.changed.emit({ coverMediaId: m?.id ?? null });
  }

  protected toggleTag(id: string): void {
    const ids = this.meta().tagIds;
    if (ids.includes(id)) this.changed.emit({ tagIds: ids.filter((x) => x !== id) });
    else if (ids.length < MAX_TAGS) this.changed.emit({ tagIds: [...ids, id] });
  }

  protected tagClass(id: string): string {
    const on = this.meta().tagIds.includes(id);
    return `${TAG} ${on ? `${TINT_CLASSES[tintFor(id)]} ring-transparent` : "bg-surface text-fg-muted ring-border hover:bg-hover hover:text-fg"}`;
  }
}
