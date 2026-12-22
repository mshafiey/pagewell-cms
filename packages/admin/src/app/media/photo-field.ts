import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from "@angular/core";
import type { Media } from "@pagewell/schemas";
import { Api } from "../core/api";
import { readMedia, thumbnailUrl } from "./media.api";
import { PhotoPicker } from "./photo-picker";

/** One photo of a post or a section, like "Cover photo" (`label`): shows it, changes it or takes it out. */
@Component({
  selector: "pw-photo-field",
  imports: [PhotoPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    img {
      display: block;
      max-inline-size: 16rem;
      border-radius: var(--radius);
    }
  `,
  template: `
    <section class="card stack" lang="en" [attr.aria-label]="label()">
      <strong>{{ label() }}</strong>
      @if (photo(); as media) { <img [src]="thumbnail(media)" [alt]="media.filename" /> }
      @if (choosing()) {
        <pw-photo-picker (picked)="choose($event)" (closed)="choosing.set(false)" />
      } @else {
        <div class="row">
          <button type="button" class="secondary" (click)="choosing.set(true)">Choose {{ label().toLowerCase() }}</button>
          @if (mediaId()) { <button type="button" class="secondary" (click)="changed.emit(null)">Remove {{ label().toLowerCase() }}</button> }
        </div>
      }
    </section>
  `,
})
export class PhotoField {
  private readonly api = inject(Api);
  readonly label = input.required<string>();
  readonly mediaId = input.required<string | null>();
  readonly changed = output<string | null>();
  protected readonly thumbnail = thumbnailUrl;
  protected readonly photo = signal<Media | null>(null);
  protected readonly choosing = signal(false);

  constructor() {
    effect(() => void this.show(this.mediaId()));
  }

  protected choose([photo]: Media[]): void {
    this.choosing.set(false);
    if (photo) this.changed.emit(photo.id);
  }

  /** A photo that cannot be read (deleted meanwhile) shows no picture; the buttons still work. */
  private async show(id: string | null): Promise<void> {
    this.photo.set(null);
    const photo = id ? await readMedia(this.api, id).catch(() => null) : null;
    if (id === this.mediaId()) this.photo.set(photo);
  }
}
