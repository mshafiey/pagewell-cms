import { DialogRef } from "@angular/cdk/dialog";
import { Component, computed, Injectable, inject, type OnDestroy, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { MEDIA_USES_MAX, type Media, type MediaUses } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { Button } from "../../shared/ui/button";
import { DialogFrame, UiDialog } from "../../shared/ui/dialog";
import { Control } from "../../shared/ui/form-field";
import { Icon } from "../../shared/ui/icon";
import { Segmented, type SegmentedOption } from "../../shared/ui/segmented";
import { MediaUpload } from "./media-dialogs";
import { MediaGrid } from "./media-grid";

/** The search waits until the person stops typing. */
const TYPING_MS = 300;

/** My photos: search in the whole library, where each photo is used, upload. Use through `MediaPicker.pick()`. */
@Component({
  selector: "pw-media-picker",
  imports: [FormsModule, Button, Control, DialogFrame, Icon, MediaGrid, Segmented],
  template: `
    <pw-dialog title="My photos">
      <div class="flex flex-wrap items-center gap-2">
        <input pwInput dir="auto" type="search" placeholder="Search, for example: cake" aria-label="Search my photos"
          [ngModel]="q()" (ngModelChange)="search($event)" />
        <pw-segmented label="Show" [options]="filters" [(selected)]="show" />
        <button pwButton type="button" variant="secondary" size="sm" (click)="upload()"><pw-icon name="plus" class="size-4" />Upload</button>
      </div>
      @if (error(); as e) { <p role="alert" class="mt-3 text-danger">{{ e }}</p> }
      <p role="status" class="my-3 text-sm text-fg-muted">{{ note() }}</p>
      <pw-media-grid [items]="shown()" [uses]="uses()" (chosen)="ref.close($event)" />
      @if (next()) {
        <button pwButton type="button" variant="secondary" class="mt-3" [busy]="loading()" (click)="load(true)">Load more</button>
      }
    </pw-dialog>
  `,
})
export class MediaPickerDialog implements OnDestroy {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(UiDialog);
  protected readonly ref = inject<DialogRef<Media>>(DialogRef);
  protected readonly filters: SegmentedOption[] = [
    { id: "all", label: "All" },
    { id: "used", label: "Used on the site" },
    { id: "free", label: "Not used yet" },
  ];
  protected readonly q = signal("");
  protected readonly show = signal("all");
  private readonly items = signal<Media[]>([]);
  protected readonly uses = signal<MediaUses | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly shown = computed(() =>
    this.items().filter((m) => {
      if (!m.mimeType.startsWith("image/")) return false;
      return this.show() === "all" || (this.show() === "used") === !!this.uses()?.[m.id];
    }),
  );
  protected readonly note = computed(() => {
    const n = this.shown().length;
    if (this.loading()) return "Loading";
    if (n > 0) return n === 1 ? "1 photo" : `${n} photos`;
    if (this.next()) return "None of the newest photos. Load more to look further.";
    if (this.q()) return `No photo found for “${this.q()}”. Try another word, or upload a new one.`;
    return "No photos here yet.";
  });
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The newest search: an answer to an older one is dropped. */
  private asked = 0;

  constructor() {
    void this.load();
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected search(q: string): void {
    this.q.set(q);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(), TYPING_MS);
  }

  protected async load(more = false): Promise<void> {
    const mine = ++this.asked;
    this.loading.set(true);
    this.error.set(null);
    const q = this.q().trim();
    const query = [`limit=${MEDIA_USES_MAX}`];
    if (q) query.push(`search=${encodeURIComponent(q)}`);
    if (more && this.next()) query.push(`cursor=${this.next()}`);
    try {
      const page = await firstValueFrom(
        this.api.get<{ items: Media[]; nextCursor: string | null }>(`media?${query.join("&")}`),
      );
      const ids = page.items.map((m) => m.id).join(",");
      const uses = ids ? await firstValueFrom(this.api.get<MediaUses>(`media/uses?ids=${ids}`)) : {};
      if (mine !== this.asked) return;
      this.items.update((old) => (more ? [...old, ...page.items] : page.items));
      this.uses.update((old) => (more ? { ...old, ...uses } : uses));
      this.next.set(page.nextCursor);
    } catch {
      if (mine === this.asked) this.error.set("The photos could not be loaded. Try again.");
    } finally {
      if (mine === this.asked) this.loading.set(false);
    }
  }

  /** A new photo is the one the person wants here. */
  protected async upload(): Promise<void> {
    const media = await firstValueFrom(this.dialog.open<Media>(MediaUpload).closed);
    if (media) this.ref.close(media);
  }
}

@Injectable({ providedIn: "root" })
export class MediaPicker {
  private readonly dialog = inject(UiDialog);

  /** Resolves the chosen media, or `undefined` when the dialog was closed. */
  pick(): Promise<Media | undefined> {
    return firstValueFrom(this.dialog.open<Media>(MediaPickerDialog).closed);
  }
}
