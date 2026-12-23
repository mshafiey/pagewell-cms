import { Injectable, inject, signal } from "@angular/core";
import type {
  Category,
  ContentStatus,
  CreatePostInput,
  Locale,
  Post,
  PostCounts,
  PostRevision,
  PostTransitionInput,
  UpdatePostInput,
  User,
} from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";

export interface PostFilters {
  status?: ContentStatus;
  q?: string;
  trashed?: boolean;
  ai?: boolean;
  categoryId?: string;
  authorId?: string;
  locale?: Locale;
}

interface PostPage {
  items: Post[];
  nextCursor: string | null;
}

function toQuery(filters: PostFilters, cursor: string | null): string {
  const params = new URLSearchParams({ limit: "20" });
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (filters.trashed) params.set("trashed", "true");
  if (filters.ai) params.set("ai", "true");
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.authorId) params.set("authorId", filters.authorId);
  if (filters.locale) params.set("locale", filters.locale);
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

/** Posts list, one open post, revisions. All HTTP goes through ApiClient. */
@Injectable({ providedIn: "root" })
export class PostsStore {
  private readonly api = inject(ApiClient);

  readonly items = signal<Post[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  /** Tab counts, categories and people for the list. Each stays `null` when it fails or is not allowed. */
  readonly counts = signal<PostCounts | null>(null);
  readonly categories = signal<Category[] | null>(null);
  readonly authors = signal<User[] | null>(null);

  /** Counts and filter choices. People need `users:manage` (first 50 only); others still filter by "Mine". */
  async loadLookups(): Promise<void> {
    const get = <T>(path: string) => firstValueFrom(this.api.get<T>(path)).catch(() => null);
    const [counts, categories, users] = await Promise.all([
      get<PostCounts>("posts/counts"),
      get<Category[]>("categories"),
      get<{ items: User[] }>("users?limit=50"),
    ]);
    this.counts.set(counts);
    this.categories.set(categories);
    this.authors.set(users?.items ?? null);
  }

  async load(filters: PostFilters, more = false): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const cursor = more ? this.nextCursor() : null;
      const page = await firstValueFrom(this.api.get<PostPage>(`posts?${toQuery(filters, cursor)}`));
      this.items.set(more ? [...this.items(), ...page.items] : page.items);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.error.set("Could not load posts.");
    } finally {
      this.loading.set(false);
    }
  }

  get(id: string): Promise<Post> {
    return firstValueFrom(this.api.get<Post>(`posts/${id}`));
  }

  create(input: CreatePostInput): Promise<Post> {
    return firstValueFrom(this.api.post<Post>("posts", input));
  }

  /** Saves over the version this person has open; the server refuses when somebody changed it since. */
  update(post: Post, input: UpdatePostInput): Promise<Post> {
    return firstValueFrom(this.api.put<Post>(`posts/${post.id}`, { ...input, baseRevision: post.updatedAt }));
  }

  transition(id: string, input: PostTransitionInput): Promise<Post> {
    return firstValueFrom(this.api.post<Post>(`posts/${id}/transition`, input));
  }

  revisions(id: string): Promise<PostRevision[]> {
    return firstValueFrom(this.api.get<PostRevision[]>(`posts/${id}/revisions`));
  }

  restoreRevision(post: Post, revisionId: string): Promise<Post> {
    const base = encodeURIComponent(post.updatedAt);
    return firstValueFrom(
      this.api.post<Post>(`posts/${post.id}/revisions/${revisionId}/restore?baseRevision=${base}`),
    );
  }

  trash(id: string): Promise<unknown> {
    return firstValueFrom(this.api.post(`posts/${id}/trash`));
  }

  /** Out of the trash; it keeps the status it had (a draft or in review). */
  restore(id: string): Promise<unknown> {
    return firstValueFrom(this.api.post(`posts/${id}/restore`));
  }

  /** Only what is in the trash; there is no way back (22.6). */
  deleteForever(id: string): Promise<unknown> {
    return firstValueFrom(this.api.delete(`posts/${id}`));
  }

  /** One batch of the trash, deleted for good; `more` = call again. */
  emptyTrash(): Promise<{ deleted: number; more: boolean }> {
    return firstValueFrom(this.api.delete<{ deleted: number; more: boolean }>("posts/trash"));
  }
}
