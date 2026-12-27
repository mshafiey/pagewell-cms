import { Injectable, inject, signal } from "@angular/core";
import type { Media, MediaUse, MediaUses, UpdateMediaInput } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { Api } from "../../core/api";
import { ApiClient } from "../../core/api-client";
import { uploadFile } from "../../media/media.api";

interface MediaList {
  items: Media[];
  nextCursor: string | null;
}

export const mediaUrl = (m: Pick<Media, "key">, width?: number): string =>
  width ? `/${m.key.replace(/(\.[^.]+)$/, `-${width}$1`)}` : `/${m.key}`;

/** Media list, upload, alt text. Files go through `Api`, the rest through ApiClient. */
@Injectable({ providedIn: "root" })
export class MediaStore {
  private readonly api = inject(ApiClient);
  private readonly files = inject(Api);

  readonly items = signal<Media[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  async load(more = false): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const cursor = more ? this.nextCursor() : null;
      const query = cursor ? `media?limit=24&cursor=${encodeURIComponent(cursor)}` : "media?limit=24";
      const page = await firstValueFrom(this.api.get<MediaList>(query));
      this.items.set(more ? [...this.items(), ...page.items] : page.items);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.error.set("Could not load media.");
    } finally {
      this.loading.set(false);
    }
  }

  private put(media: Media): void {
    this.items.set(this.items().map((m) => (m.id === media.id ? media : m)));
  }

  /** A photo goes up as it is and gets its smaller copies (ADR 0107); a PDF goes up as it is. */
  async upload(file: File, alt: Media["alt"]): Promise<Media> {
    const media = await uploadFile(this.files, file, { alt });
    this.items.set([media, ...this.items()]);
    return media;
  }

  /** 24.12: a new version of the file: same id, so posts and pages need no change. */
  async replace(id: string, file: File): Promise<Media> {
    const media = await uploadFile(this.files, file, { replaces: id });
    this.put(media);
    return media;
  }

  async get(id: string): Promise<Media> {
    return firstValueFrom(this.api.get<Media>(`media/${id}`));
  }

  /** The texts and, when given, the name. */
  async updateAlt(id: string, input: UpdateMediaInput): Promise<Media> {
    const media = await firstValueFrom(this.api.put<Media>(`media/${id}`, input));
    this.put(media);
    return media;
  }

  /** What shows this file, on the website or in the test preview. */
  async usage(id: string): Promise<MediaUse[]> {
    return (await firstValueFrom(this.api.get<MediaUses>(`media/uses?ids=${id}`)))[id] ?? [];
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.api.delete(`media/${id}`));
    this.items.set(this.items().filter((m) => m.id !== id));
  }
}
