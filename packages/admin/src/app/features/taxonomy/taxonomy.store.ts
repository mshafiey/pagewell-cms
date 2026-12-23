import { Injectable, inject, signal } from "@angular/core";
import type {
  Category,
  CreateCategoryInput,
  CreateTagInput,
  Tag,
  UpdateCategoryInput,
  UpdateTagInput,
} from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";

/** Categories and tags. All HTTP goes through ApiClient. */
@Injectable({ providedIn: "root" })
export class TaxonomyStore {
  private readonly api = inject(ApiClient);
  readonly categories = signal<Category[]>([]);
  readonly tags = signal<Tag[]>([]);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const [c, t] = await Promise.all([
        firstValueFrom(this.api.get<Category[]>("categories")),
        firstValueFrom(this.api.get<Tag[]>("tags")),
      ]);
      this.categories.set(c);
      this.tags.set(t);
    } catch {
      this.error.set("Could not load categories and tags.");
    }
  }

  async saveCategory(id: string | null, input: CreateCategoryInput | UpdateCategoryInput): Promise<void> {
    await firstValueFrom(id ? this.api.put(`categories/${id}`, input) : this.api.post("categories", input));
    await this.load();
  }

  async removeCategory(id: string): Promise<void> {
    await firstValueFrom(this.api.delete(`categories/${id}`));
    await this.load();
  }

  async saveTag(id: string | null, input: CreateTagInput | UpdateTagInput): Promise<void> {
    await firstValueFrom(id ? this.api.put(`tags/${id}`, input) : this.api.post("tags", input));
    await this.load();
  }

  async removeTag(id: string): Promise<void> {
    await firstValueFrom(this.api.delete(`tags/${id}`));
    await this.load();
  }
}
