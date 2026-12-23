import { Component, effect, inject, input, signal } from "@angular/core";
import { Icon } from "../../shared/ui/icon";
import { MediaStore, mediaUrl } from "../media/media.store";

/** The small photo of an entry. Decoration: the name stands next to it. */
@Component({
  selector: "pw-entry-photo",
  imports: [Icon],
  host: {
    class:
      "grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-muted text-fg-faint",
  },
  template: `
    @if (url(); as src) { <img [src]="src" alt="" loading="lazy" class="size-full object-cover" /> }
    @else { <pw-icon name="user" class="size-5" /> }
  `,
})
export class EntryPhoto {
  private readonly media = inject(MediaStore);
  readonly mediaId = input<string>();
  protected readonly url = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.mediaId();
      this.url.set(null);
      if (id) void this.load(id);
    });
  }

  private async load(id: string): Promise<void> {
    const photo = await this.media.get(id).catch(() => null);
    if (photo && this.mediaId() === id) {
      this.url.set(mediaUrl(photo, photo.variants.includes(480) ? 480 : undefined));
    }
  }
}
