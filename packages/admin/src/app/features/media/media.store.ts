import { Injectable, inject, signal } from "@angular/core";
import type { CreateMediaInput, Media, MediaUses, UpdateMediaInput } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { cleanFilename } from "../../media/media.api";
import { resizeImage, webpName } from "./resize";

interface MediaList {
  items: Media[];
  nextCursor: string | null;
}

export const mediaUrl = (m: Pick<Media, "key">, width?: number): string =>
  width ? `/${m.key.replace(/(\.[^.]+)$/, `-${width}$1`)}` : `/${m.key}`;

/** Media list, upload (with in-browser resize), alt text. All HTTP goes through ApiClient. */
@Injectable({ providedIn: "root" })
export class MediaStore {
  private readonly api = inject(ApiClient);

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

  /** Images are re-encoded to WebP and get variants; PDFs go up as they are. */
  private async prepare(file: File, alt: Media["alt"]) {
    const isPdf = file.type === "application/pdf";
    const resized = isPdf ? null : await resizeImage(file);
    const body = resized?.original ?? file;
    const meta: CreateMediaInput = {
      filename: cleanFilename(isPdf ? file.name : webpName(file.name)),
      mimeType: isPdf ? "application/pdf" : "image/webp",
      size: body.size,
      ...(resized ? { width: resized.width, height: resized.height } : {}),
      alt,
    };
    return {
      body,
      query: `meta=${encodeURIComponent(JSON.stringify(meta))}`,
      variants: resized?.variants ?? [],
    };
  }

  private put(media: Media): void {
    this.items.set(this.items().map((m) => (m.id === media.id ? media : m)));
  }

  /** A failed variant is not fatal: the original is stored and the page falls back to it. */
  private async sendVariants(first: Media, variants: { width: number; blob: Blob }[]): Promise<Media> {
    let media = first;
    for (const v of variants) {
      try {
        media = await firstValueFrom(this.api.put<Media>(`media/${media.id}/variants/${v.width}`, v.blob));
        this.put(media);
      } catch {
        break;
      }
    }
    return media;
  }

  async upload(file: File, alt: Media["alt"]): Promise<Media> {
    const { body, query, variants } = await this.prepare(file, alt);
    const media = await firstValueFrom(this.api.post<Media>(`media?${query}`, body));
    this.items.set([media, ...this.items()]);
    return this.sendVariants(media, variants);
  }

  /** 24.12: a new version of the file: same id, so posts and pages need no change. */
  async replace(id: string, file: File): Promise<Media> {
    const { body, query, variants } = await this.prepare(file, []);
    const media = await firstValueFrom(this.api.put<Media>(`media/${id}/file?${query}`, body));
    this.put(media);
    return this.sendVariants(media, variants);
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

  /** The names of what shows this file, on the website or in the test preview. */
  async usage(id: string): Promise<string[]> {
    return (await firstValueFrom(this.api.get<MediaUses>(`media/uses?ids=${id}`)))[id] ?? [];
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.api.delete(`media/${id}`));
    this.items.set(this.items().filter((m) => m.id !== id));
  }
}
