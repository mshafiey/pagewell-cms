import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { Category, Tag, TermTranslation } from "@pagewell/schemas";
import { apiErrorMessage } from "../../core/api-client";
import { tintFor } from "../../shared/content";
import { Running } from "../../shared/running";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { EmptyState } from "../../shared/ui/empty-state";
import { Control } from "../../shared/ui/form-field";
import { Icon } from "../../shared/ui/icon";
import { PageHeader } from "../../shared/ui/page-header";
import { TINT_CLASSES } from "../../shared/ui/tile";
import { CategoryPicker } from "./category-picker";
import { type CategoryColor, type CategoryIcon, iconName, tintClass } from "./category-style";
import { allowedParents, flattenTree, nameHas, nameOf } from "./category-tree";
import { TaxonomyStore } from "./taxonomy.store";
import { emptyDraft, type TermDraft, toDraft } from "./term-draft";
import { TermForm } from "./term-form";

type Editing = {
  kind: "category" | "tag";
  id: string | null;
  draft: TermDraft;
  parentId: string | null;
  icon: CategoryIcon | null;
  color: CategoryColor | null;
};

@Component({
  selector: "pw-taxonomy-page",
  host: { class: "pw-kit block" },
  imports: [FormsModule, Button, Card, Control, EmptyState, Icon, PageHeader, TermForm, CategoryPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Categories" description="Group your posts with categories and tags, so readers find them." />
    @if (store.error() ?? failure(); as err) { <p role="alert" class="mb-3 text-danger">{{ err }}</p> }
    @if (editing(); as e) {
      <pw-term-form class="mb-6" [heading]="(e.id ? 'Edit ' : 'New ') + e.kind" [initial]="e.draft" [busy]="running.is('save')" (saved)="save(e, $event)" (cancelled)="editing.set(null)">
        @if (e.kind === "category") {
          <label class="block text-sm font-medium" for="parent">Parent category</label>
          <select pwSelect id="parent" [ngModel]="e.parentId" (ngModelChange)="setParent($event)">
            <option [ngValue]="null">None (top level)</option>
            @for (r of parents(); track r.category.id) {
              <option [ngValue]="r.category.id">{{ "— ".repeat(r.depth - 1) }}{{ name(r.category) }}</option>
            }
          </select>
          <pw-category-picker [icon]="e.icon" [color]="e.color" (iconChange)="setStyle({ icon: $event })" (colorChange)="setStyle({ color: $event })" />
        }
      </pw-term-form>
    }
    <div class="grid items-start gap-6 lg:grid-cols-2">
      <section pwPanel class="min-w-0" aria-labelledby="cats">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 id="cats" class="font-semibold">Categories <span class="text-xs font-normal text-fg-muted">(up to 3 levels)</span></h2>
          <button pwButton size="sm" (click)="add('category')">＋ New category</button>
        </div>
        <input pwInput type="search" dir="auto" aria-label="Search categories" placeholder="Search categories" class="mb-3" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        @if (rows().length === 0) { <pw-empty-state title="No categories" icon="grid" tint="amber" description="Create the first one." /> }
        <ul class="divide-y divide-border">
          @for (r of rows(); track r.category.id) {
            <li class="flex min-h-11 items-center justify-between gap-2 py-2" [style.padding-inline-start.rem]="(r.depth - 1) * 1.5">
              <span class="flex min-w-0 items-center gap-2">
                <span aria-hidden="true" [class]="tile(r.category)"><pw-icon [name]="iconOf(r.category)" class="size-4" /></span>
                <span dir="auto" class="truncate">{{ name(r.category) }}</span>
              </span>
              <span class="flex shrink-0 gap-1">
                <button pwButton size="sm" variant="secondary" (click)="editCategory(r.category)">Edit</button>
                <button pwButton size="sm" variant="danger" [busy]="running.is('remove:' + r.category.id)" (click)="removeCategory(r.category)">Delete</button>
              </span>
            </li>
          }
        </ul>
      </section>
      <section pwPanel class="min-w-0" aria-labelledby="tags">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 id="tags" class="font-semibold">Tags</h2>
          <button pwButton size="sm" (click)="add('tag')">＋ New tag</button>
        </div>
        @if (store.tags().length === 0) { <pw-empty-state title="No tags" icon="tag" tint="amber" description="Create the first one." /> }
        <ul class="divide-y divide-border">
          @for (t of store.tags(); track t.id) {
            <li class="flex min-h-11 items-center justify-between gap-2 py-2">
              <span dir="auto" [class]="chip(t.id)"># {{ name(t) }}</span>
              <span class="flex shrink-0 gap-1">
                <button pwButton size="sm" variant="secondary" (click)="editTag(t)">Edit</button>
                <button pwButton size="sm" variant="danger" [busy]="running.is('remove:' + t.id)" (click)="removeTag(t)">Delete</button>
              </span>
            </li>
          }
        </ul>
      </section>
    </div>
  `,
})
export class TaxonomyPage {
  protected readonly store = inject(TaxonomyStore);
  private readonly confirm = inject(ConfirmService);
  protected readonly editing = signal<Editing | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected tile(c: Category): string {
    const tint = c.color ? tintClass(c.color) : TINT_CLASSES[tintFor(c.id)];
    return `grid size-8 shrink-0 place-items-center rounded-lg ${tint}`;
  }
  protected iconOf(c: Category) {
    return iconName(c.icon);
  }
  protected chip(id: string): string {
    return `truncate rounded-full px-2.5 py-1 text-xs font-semibold ${TINT_CLASSES[tintFor(id)]}`;
  }
  protected readonly query = signal("");
  protected readonly rows = computed(() => {
    const all = flattenTree(this.store.categories());
    const q = this.query().trim().toLowerCase();
    if (!q) return all;
    const keep = new Set<string>();
    for (const r of all.filter((x) => nameHas(x.category, q))) {
      for (let c: Category | undefined = r.category; c && !keep.has(c.id); ) {
        keep.add(c.id);
        const parentId: string | null = c.parentId;
        c = all.find((x) => x.category.id === parentId)?.category;
      }
    }
    return all.filter((r) => keep.has(r.category.id));
  });
  protected readonly parents = computed(() =>
    allowedParents(this.store.categories(), this.editing()?.id ?? null),
  );
  protected readonly name = nameOf;

  constructor() {
    void this.store.load();
  }

  protected add(kind: "category" | "tag"): void {
    this.editing.set({ kind, id: null, draft: emptyDraft(), parentId: null, icon: null, color: null });
  }

  protected editCategory(c: Category): void {
    this.editing.set({
      kind: "category",
      id: c.id,
      draft: toDraft(c.translations),
      parentId: c.parentId,
      icon: c.icon,
      color: c.color,
    });
  }

  protected editTag(t: Tag): void {
    this.editing.set({
      kind: "tag",
      id: t.id,
      draft: toDraft(t.translations),
      parentId: null,
      icon: null,
      color: null,
    });
  }

  protected setParent(parentId: string | null): void {
    this.editing.update((e) => (e ? { ...e, parentId } : e));
  }

  protected setStyle(style: { icon?: CategoryIcon | null; color?: CategoryColor | null }): void {
    this.editing.update((e) => (e ? { ...e, ...style } : e));
  }

  protected async save(e: Editing, translations: TermTranslation[]): Promise<void> {
    await this.run("save", async () => {
      if (e.kind === "category") {
        const now = this.editing() ?? e;
        await this.store.saveCategory(e.id, {
          translations,
          parentId: now.parentId,
          icon: now.icon,
          color: now.color,
        });
      } else await this.store.saveTag(e.id, { translations });
      this.editing.set(null);
    });
  }

  protected async removeCategory(c: Category): Promise<void> {
    if (
      await this.confirm.ask({
        title: "Delete category",
        message: `Delete "${nameOf(c)}"? Its posts stay, without a category. This cannot be undone.`,
        confirmLabel: "Delete",
        danger: true,
      })
    )
      await this.run(`remove:${c.id}`, () => this.store.removeCategory(c.id));
  }

  protected async removeTag(t: Tag): Promise<void> {
    if (
      await this.confirm.ask({
        title: "Delete tag",
        message: `Delete "${nameOf(t)}"? Its posts stay, without this tag. This cannot be undone.`,
        confirmLabel: "Delete",
        danger: true,
      })
    )
      await this.run(`remove:${t.id}`, () => this.store.removeTag(t.id));
  }

  protected readonly running = new Running();

  private async run(key: string, fn: () => Promise<void>): Promise<void> {
    this.failure.set(null);
    try {
      await this.running.run(key, fn);
    } catch (err) {
      this.failure.set(apiErrorMessage(err, "That did not work. Check the fields and try again."));
    }
  }
}
