import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { MEDIA_MIME_TYPES, type Media } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { listMedia, thumbnailUrl, uploadImage } from "./media.api";

/** Chooses one photo, or several in the order they are chosen, from the library or this device. */
@Component({
  selector: "pw-photo-picker",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .photos {
      display: grid;
      gap: 0.6rem;
      grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
      max-block-size: 22rem;
      overflow-y: auto;
    }
    .photos button {
      position: relative;
      padding: 0;
      overflow: hidden;
      background: transparent;
      border: 3px solid var(--border);
    }
    .photos button[aria-pressed="true"] {
      border-color: var(--primary);
    }
    img {
      display: block;
      inline-size: 100%;
      aspect-ratio: 1;
      object-fit: cover;
    }
    .place {
      position: absolute;
      inset-block-start: 0;
      inset-inline-end: 0;
      padding-inline: 0.5rem;
      background: var(--primary);
      color: var(--on-primary);
    }
  `,
  template: `
    <section class="card stack" aria-label="Choose photos">
      <label class="field">Upload from this device
        <input type="file" [multiple]="many()" [accept]="accept" [disabled]="busy()" (change)="upload($event)" />
      </label>
      @if (busy()) { <p role="status" class="muted">Uploading…</p> }
      @for (message of errors(); track $index) { <p role="alert" class="error">{{ message }}</p> }
      @if (photos()?.length === 0) { <p class="muted">This site has no photos yet.</p> }
      <div class="photos">
        @for (photo of photos(); track photo.id) {
          <button type="button" [attr.aria-pressed]="place(photo) > 0" [attr.aria-label]="many() && place(photo) ? place(photo) + ', ' + photo.filename : photo.filename" (click)="toggle(photo)">
            <img [src]="thumbnail(photo)" alt="" loading="lazy" />
            @if (many() && place(photo); as number) { <span class="place">{{ number }}</span> }
          </button>
        }
      </div>
      <div class="row">
        <button type="button" [disabled]="busy() || chosen().length === 0" (click)="picked.emit(chosen())">Use chosen photos</button>
        <button type="button" class="secondary" (click)="closed.emit()">Cancel</button>
        @if (next()) { <button type="button" class="secondary" [disabled]="loading()" (click)="load()">Show more</button> }
      </div>
    </section>
  `,
})
export class PhotoPicker {
  private readonly api = inject(Api);
  readonly many = input(false);
  readonly picked = output<Media[]>();
  readonly closed = output<void>();
  protected readonly accept = MEDIA_MIME_TYPES.filter((type) => type.startsWith("image/")).join(",");
  protected readonly thumbnail = thumbnailUrl;
  protected readonly photos = signal<Media[] | null>(null);
  protected readonly chosen = signal<Media[]>([]);
  protected readonly next = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly loading = signal(false);
  protected readonly errors = signal<string[]>([]);

  constructor() {
    void this.load();
  }

  /** 1 for the photo chosen first; 0 = not chosen. */
  protected place(photo: Media): number {
    return this.chosen().findIndex((p) => p.id === photo.id) + 1;
  }

  protected toggle(photo: Media): void {
    this.chosen.update((old) => {
      if (old.some((p) => p.id === photo.id)) return old.filter((p) => p.id !== photo.id);
      return this.many() ? [...old, photo] : [photo];
    });
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await listMedia(this.api, this.next());
      const known = new Set(this.photos()?.map((p) => p.id));
      // A photo uploaded meanwhile stands in the list already.
      const photos = page.items.filter((m) => m.mimeType.startsWith("image/") && !known.has(m.id));
      this.photos.update((old) => [...(old ?? []), ...photos]);
      this.next.set(page.nextCursor);
    } catch (err) {
      this.errors.set([errorMessage(err, "Could not load the photos.")]);
    } finally {
      this.loading.set(false);
    }
  }

  /** One file at a time: each photo's copies are drawn in this browser, which takes memory. */
  protected async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    this.busy.set(true);
    this.errors.set([]);
    for (const file of input.files ?? []) {
      try {
        const photo = await uploadImage(this.api, file);
        this.photos.update((old) => [photo, ...(old ?? [])]);
        this.toggle(photo);
      } catch (err) {
        this.errors.update((old) => [...old, `${file.name}: ${errorMessage(err, "Could not upload it.")}`]);
      }
    }
    this.busy.set(false);
    input.value = "";
  }
}
