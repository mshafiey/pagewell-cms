import { Injectable, inject, signal } from "@angular/core";
import type { CreateRedirectInput, Redirect, UpdateRedirectInput } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";

interface RedirectList {
  items: Redirect[];
  nextCursor: string | null;
}

@Injectable({ providedIn: "root" })
export class RedirectsStore {
  private readonly api = inject(ApiClient);
  readonly items = signal<Redirect[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  async load(more = false): Promise<void> {
    this.error.set(null);
    try {
      const cursor = more ? this.nextCursor() : null;
      const q = cursor ? `redirects?limit=50&cursor=${encodeURIComponent(cursor)}` : "redirects?limit=50";
      const page = await firstValueFrom(this.api.get<RedirectList>(q));
      this.items.set(more ? [...this.items(), ...page.items] : page.items);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.error.set("Could not load redirects.");
    }
  }

  async create(input: CreateRedirectInput): Promise<void> {
    const r = await firstValueFrom(this.api.post<Redirect>("redirects", input));
    this.items.set([r, ...this.items()]);
  }

  async update(id: string, input: UpdateRedirectInput): Promise<void> {
    const r = await firstValueFrom(this.api.put<Redirect>(`redirects/${id}`, input));
    this.items.set(this.items().map((x) => (x.id === id ? r : x)));
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.api.delete(`redirects/${id}`));
    this.items.set(this.items().filter((x) => x.id !== id));
  }
}
