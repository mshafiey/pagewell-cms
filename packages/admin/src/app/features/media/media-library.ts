import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { Media } from "@pagewell/schemas";
import { Button } from "../../shared/ui/button";
import { UiDialog } from "../../shared/ui/dialog";
import { EmptyState } from "../../shared/ui/empty-state";
import { Control } from "../../shared/ui/form-field";
import { Icon } from "../../shared/ui/icon";
import { PageHeader } from "../../shared/ui/page-header";
import { Segmented, type SegmentedOption } from "../../shared/ui/segmented";
import { MediaStore } from "./media.store";
import { MediaEdit, MediaUpload } from "./media-dialogs";
import { MediaGrid, matchesKind, matchesSearch } from "./media-grid";

@Component({
  selector: "pw-media-library",
  host: { class: "pw-kit block" },
  imports: [FormsModule, Button, Control, EmptyState, Icon, MediaGrid, PageHeader, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Photos" [description]="count() + ' · images and PDFs for your posts and pages'">
      <button pwButton (click)="upload()"><pw-icon name="plus" class="size-4" /> Upload</button>
    </pw-page-header>
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="flex h-10 min-w-0 basis-full items-center gap-2 rounded-xl bg-surface px-3 text-fg-faint shadow-sm ring-1 ring-fg/10 sm:max-w-sm sm:flex-none sm:basis-80">
        <pw-icon name="search" class="size-4" />
        <input class="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none" dir="auto" type="search" placeholder="Search by name or description" aria-label="Search media"
          [ngModel]="q()" (ngModelChange)="q.set($event)" />
      </label>
      <pw-segmented label="Show" [options]="filters" [(selected)]="kind" />
      <pw-segmented label="View" [options]="views" [(selected)]="view" />
    </div>
    @if (store.error(); as err) { <p role="alert" class="text-danger">{{ err }}</p> }
    @if (shown().length === 0 && !store.loading()) {
      <pw-empty-state title="No photos yet" icon="image" tint="pink" description="Upload an image or a PDF to get started." />
    } @else {
      <pw-media-grid [items]="shown()" [view]="view() === 'list' ? 'list' : 'grid'" (chosen)="edit($event)" />
      @if (store.nextCursor()) {
        <button pwButton variant="secondary" class="mt-4" [busy]="store.loading()" (click)="store.load(true)">Load more</button>
      }
    }
  `,
})
export class MediaLibrary {
  protected readonly store = inject(MediaStore);
  private readonly dialog = inject(UiDialog);
  protected readonly q = signal("");
  protected readonly view = signal("grid");
  protected readonly kind = signal("all");
  protected readonly filters: SegmentedOption[] = [
    { id: "all", label: "All" },
    { id: "image", label: "Photos" },
    { id: "pdf", label: "PDFs" },
  ];
  protected readonly views: SegmentedOption[] = [
    { id: "grid", label: "Grid" },
    { id: "list", label: "List" },
  ];
  protected readonly shown = computed(() =>
    this.store.items().filter((m) => matchesSearch(m, this.q()) && matchesKind(m, this.kind())),
  );
  protected readonly count = computed(() => {
    const n = this.store.items().length;
    return `${n} file${n === 1 ? "" : "s"}${this.store.nextCursor() ? "+" : ""}`;
  });

  constructor() {
    void this.store.load();
  }

  protected upload(): void {
    this.dialog.open(MediaUpload);
  }

  protected edit(media: Media): void {
    this.dialog.open(MediaEdit, media);
  }
}
