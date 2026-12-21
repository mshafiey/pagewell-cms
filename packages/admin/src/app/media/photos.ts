import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { MEDIA_MIME_TYPES, type Media } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { listMedia, thumbnailUrl, uploadFile } from "./media.api";

/**
 * The media library: every photo and PDF of the site, and the upload. A photo uploaded here gets its
 * smaller copies made in this browser (ADR 0040), so phones load a small file on public pages.
 */
@Component({
  selector: "pw-photos",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      list-style: none;
      padding: 0;
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    }
    img {
      inline-size: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      display: block;
    }
    .name {
      overflow-wrap: anywhere;
      margin-block-start: 0.4rem;
    }
  `,
  template: `
    <h1>Photos</h1>
    <label class="field">
      Upload photos or PDFs
      <input type="file" multiple [accept]="accept" [disabled]="busy()" (change)="upload($event)" />
    </label>
    @if (status()) { <p class="muted" role="status">{{ status() }}</p> }
    @for (message of errors(); track $index) { <p role="alert" class="error">{{ message }}</p> }
    @if (items() === null && errors().length === 0) {
      <p class="muted">Loading…</p>
    } @else if (items()?.length === 0) {
      <p class="muted">This site has no photos yet.</p>
    }
    <ul>
      @for (media of items(); track media.id) {
        <li class="card">
          @if (media.width !== null) {
            <img [src]="thumbnail(media)" [alt]="media.alt[0]?.alt ?? ''" loading="lazy" />
          }
          <p class="name" dir="auto">{{ media.filename }}</p>
        </li>
      }
    </ul>
    @if (next()) { <button type="button" class="secondary" (click)="load()">Show more</button> }
  `,
})
export class Photos {
  private readonly api = inject(Api);
  protected readonly accept = MEDIA_MIME_TYPES.join(",");
  protected readonly thumbnail = thumbnailUrl;
  protected readonly items = signal<Media[] | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly status = signal("");
  protected readonly errors = signal<string[]>([]);

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    try {
      const page = await listMedia(this.api, this.next());
      this.items.update((old) => [...(old ?? []), ...page.items]);
      this.next.set(page.nextCursor);
    } catch (err) {
      this.errors.set([errorMessage(err, "Could not load the photos.")]);
    }
  }

  /** One file at a time: each photo's copies are drawn in this browser, which takes memory. */
  protected async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    this.busy.set(true);
    this.errors.set([]);
    for (const [i, file] of files.entries()) {
      this.status.set(`Uploading ${i + 1} of ${files.length}…`);
      try {
        const media = await uploadFile(this.api, file);
        this.items.update((old) => [media, ...(old ?? [])]);
      } catch (err) {
        this.errors.update((old) => [...old, `${file.name}: ${errorMessage(err, "Could not upload it.")}`]);
      }
    }
    this.status.set("");
    this.busy.set(false);
    input.value = "";
  }
}
